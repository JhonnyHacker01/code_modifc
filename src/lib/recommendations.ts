import { supabase, CropType, Recommendation } from './supabase';

export interface SatelliteData {
  soil_moisture: number;
  temperature: number;
  precipitation: number;
}

export async function simulateSatelliteData(
  latitude: number,
  longitude: number
): Promise<SatelliteData> {
  await new Promise(resolve => setTimeout(resolve, 800));

  const baseTemp = 22 + (Math.random() - 0.5) * 10;
  const baseMoisture = 60 + (Math.random() - 0.5) * 30;
  const basePrecipitation = 50 + Math.random() * 100;

  return {
    soil_moisture: Math.max(20, Math.min(100, baseMoisture)),
    temperature: Math.max(10, Math.min(35, baseTemp)),
    precipitation: Math.max(0, Math.min(200, basePrecipitation)),
  };
}

export function calculateFeasibility(
  cropType: CropType,
  satelliteData: SatelliteData
): { score: number; level: 'green' | 'yellow' | 'red'; text: string } {
  const conditions = cropType.optimal_conditions;
  let score = 100;
  const issues: string[] = [];

  if (conditions.min_temp && satelliteData.temperature < conditions.min_temp) {
    const diff = conditions.min_temp - satelliteData.temperature;
    score -= Math.min(30, diff * 3);
    issues.push(`temperatura baja (${satelliteData.temperature.toFixed(1)}°C)`);
  }

  if (conditions.max_temp && satelliteData.temperature > conditions.max_temp) {
    const diff = satelliteData.temperature - conditions.max_temp;
    score -= Math.min(30, diff * 3);
    issues.push(`temperatura alta (${satelliteData.temperature.toFixed(1)}°C)`);
  }

  if (conditions.min_moisture && satelliteData.soil_moisture < conditions.min_moisture) {
    const diff = conditions.min_moisture - satelliteData.soil_moisture;
    score -= Math.min(40, diff * 0.8);
    issues.push(`humedad insuficiente (${satelliteData.soil_moisture.toFixed(0)}%)`);
  }

  score = Math.round(Math.max(0, Math.min(100, score)));

  let level: 'green' | 'yellow' | 'red';
  let text: string;

  if (score >= 70) {
    level = 'green';
    text = `Excelentes condiciones para sembrar ${cropType.name}. El suelo tiene ${satelliteData.soil_moisture.toFixed(0)}% de humedad y la temperatura es óptima a ${satelliteData.temperature.toFixed(1)}°C. Es un buen momento para iniciar la siembra.`;
  } else if (score >= 40) {
    level = 'yellow';
    text = `Condiciones moderadas para ${cropType.name}. Se detectaron: ${issues.join(', ')}. Se recomienda esperar unos días o tomar medidas correctivas antes de sembrar.`;
  } else {
    level = 'red';
    text = `Condiciones desfavorables para ${cropType.name}. Problemas detectados: ${issues.join(', ')}. No se recomienda sembrar en este momento.`;
  }

  return { score, level, text };
}

export async function getCropTypes(): Promise<CropType[]> {
  const { data, error } = await supabase
    .from('crop_types')
    .select('*')
    .order('name');

  if (error) throw error;
  return data || [];
}

export async function createRecommendation(params: {
  userId: string | null;
  anonymousId: string | null;
  cropTypeId: string;
  latitude: number;
  longitude: number;
  locationName: string;
  feasibilityScore: number;
  feasibilityLevel: 'green' | 'yellow' | 'red';
  recommendationText: string;
  satelliteData: SatelliteData;
  deviceInfo: string;
}): Promise<Recommendation> {
  const { data, error } = await supabase
    .from('recommendations')
    .insert({
      user_id: params.userId,
      anonymous_id: params.anonymousId,
      crop_type_id: params.cropTypeId,
      latitude: params.latitude,
      longitude: params.longitude,
      location_name: params.locationName,
      feasibility_score: params.feasibilityScore,
      feasibility_level: params.feasibilityLevel,
      recommendation_text: params.recommendationText,
      soil_moisture: params.satelliteData.soil_moisture,
      temperature: params.satelliteData.temperature,
      precipitation: params.satelliteData.precipitation,
      device_info: params.deviceInfo,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getRecommendations(
  userId: string | null,
  anonymousId: string | null
): Promise<Recommendation[]> {
  let query = supabase
    .from('recommendations')
    .select('*, crop_types(*)')
    .order('created_at', { ascending: false });

  if (userId) {
    query = query.eq('user_id', userId);
  } else if (anonymousId) {
    query = query.eq('anonymous_id', anonymousId);
  } else {
    return [];
  }

  const { data, error } = await query;

  if (error) throw error;
  return data || [];
}
