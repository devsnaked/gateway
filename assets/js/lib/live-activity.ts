/** Cidade onde a home mostra transações; `name` é a identidade (nome próprio, não traduzido) e `country` o código ISO do país. */
export type LiveRegion = { name: string; country: string; lat: number; lng: number; weight: number };

/**
 * Transação mostrada ao vivo: `region` é o nome da cidade, valor em centavos e o resultado que a resposta da API traz
 * (o tooltip começa em processamento e só mostra o resultado quando a resposta volta).
 */
export type LiveEvent = {
  id: number;
  region: string;
  kind: "charge" | "payout";
  amount: number;
  status: "succeeded" | "failed";
  at: number;
};

// Por enquanto mockado: cidades no mundo todo; as brasileiras de todas as regiões do país (capitais pesam 3 e as
// demais 2) e as de fora pesam 1 (o Brasil fica com bem mais da metade).
export const LIVE_REGIONS: LiveRegion[] = [
  { name: "São Paulo", country: "BR", lat: -23.55, lng: -46.63, weight: 3 },
  { name: "Rio de Janeiro", country: "BR", lat: -22.91, lng: -43.17, weight: 3 },
  { name: "Belo Horizonte", country: "BR", lat: -19.92, lng: -43.94, weight: 3 },
  { name: "Brasília", country: "BR", lat: -15.79, lng: -47.88, weight: 3 },
  { name: "Curitiba", country: "BR", lat: -25.43, lng: -49.27, weight: 3 },
  { name: "Porto Alegre", country: "BR", lat: -30.03, lng: -51.23, weight: 3 },
  { name: "Florianópolis", country: "BR", lat: -27.6, lng: -48.55, weight: 3 },
  { name: "Campinas", country: "BR", lat: -22.91, lng: -47.06, weight: 3 },
  { name: "Salvador", country: "BR", lat: -12.97, lng: -38.5, weight: 3 },
  { name: "Recife", country: "BR", lat: -8.05, lng: -34.9, weight: 3 },
  { name: "Fortaleza", country: "BR", lat: -3.73, lng: -38.52, weight: 3 },
  { name: "Natal", country: "BR", lat: -5.79, lng: -35.21, weight: 3 },
  { name: "Manaus", country: "BR", lat: -3.12, lng: -60.02, weight: 3 },
  { name: "Belém", country: "BR", lat: -1.46, lng: -48.5, weight: 3 },
  { name: "Goiânia", country: "BR", lat: -16.69, lng: -49.25, weight: 3 },
  { name: "Cuiabá", country: "BR", lat: -15.6, lng: -56.1, weight: 3 },
  // Norte
  { name: "Porto Velho", country: "BR", lat: -8.76, lng: -63.9, weight: 2 },
  { name: "Rio Branco", country: "BR", lat: -9.97, lng: -67.81, weight: 2 },
  { name: "Boa Vista", country: "BR", lat: 2.82, lng: -60.67, weight: 2 },
  { name: "Macapá", country: "BR", lat: 0.03, lng: -51.07, weight: 2 },
  { name: "Palmas", country: "BR", lat: -10.18, lng: -48.33, weight: 2 },
  { name: "Santarém", country: "BR", lat: -2.44, lng: -54.71, weight: 2 },
  // Nordeste
  { name: "São Luís", country: "BR", lat: -2.53, lng: -44.3, weight: 2 },
  { name: "Teresina", country: "BR", lat: -5.09, lng: -42.8, weight: 2 },
  { name: "João Pessoa", country: "BR", lat: -7.12, lng: -34.86, weight: 2 },
  { name: "Campina Grande", country: "BR", lat: -7.23, lng: -35.88, weight: 2 },
  { name: "Maceió", country: "BR", lat: -9.67, lng: -35.74, weight: 2 },
  { name: "Aracaju", country: "BR", lat: -10.91, lng: -37.07, weight: 2 },
  { name: "Feira de Santana", country: "BR", lat: -12.27, lng: -38.97, weight: 2 },
  { name: "Petrolina", country: "BR", lat: -9.39, lng: -40.5, weight: 2 },
  // Centro-Oeste
  { name: "Campo Grande", country: "BR", lat: -20.44, lng: -54.65, weight: 2 },
  { name: "Rondonópolis", country: "BR", lat: -16.47, lng: -54.64, weight: 2 },
  { name: "Anápolis", country: "BR", lat: -16.33, lng: -48.95, weight: 2 },
  // Sudeste
  { name: "Vitória", country: "BR", lat: -20.32, lng: -40.34, weight: 2 },
  { name: "Uberlândia", country: "BR", lat: -18.92, lng: -48.28, weight: 2 },
  { name: "Ribeirão Preto", country: "BR", lat: -21.18, lng: -47.81, weight: 2 },
  { name: "Juiz de Fora", country: "BR", lat: -21.76, lng: -43.35, weight: 2 },
  { name: "Santos", country: "BR", lat: -23.96, lng: -46.33, weight: 2 },
  { name: "São José dos Campos", country: "BR", lat: -23.18, lng: -45.88, weight: 2 },
  { name: "Sorocaba", country: "BR", lat: -23.5, lng: -47.46, weight: 2 },
  // Sul
  { name: "Londrina", country: "BR", lat: -23.31, lng: -51.16, weight: 2 },
  { name: "Maringá", country: "BR", lat: -23.42, lng: -51.94, weight: 2 },
  { name: "Cascavel", country: "BR", lat: -24.96, lng: -53.46, weight: 2 },
  { name: "Joinville", country: "BR", lat: -26.3, lng: -48.85, weight: 2 },
  { name: "Blumenau", country: "BR", lat: -26.92, lng: -49.07, weight: 2 },
  { name: "Caxias do Sul", country: "BR", lat: -29.17, lng: -51.18, weight: 2 },
  { name: "Pelotas", country: "BR", lat: -31.77, lng: -52.34, weight: 2 },
  { name: "Buenos Aires", country: "AR", lat: -34.6, lng: -58.38, weight: 1 },
  { name: "Montevideo", country: "UY", lat: -34.9, lng: -56.16, weight: 1 },
  { name: "Asunción", country: "PY", lat: -25.26, lng: -57.58, weight: 1 },
  { name: "Santiago", country: "CL", lat: -33.45, lng: -70.67, weight: 1 },
  { name: "Lima", country: "PE", lat: -12.05, lng: -77.04, weight: 1 },
  { name: "Bogotá", country: "CO", lat: 4.71, lng: -74.07, weight: 1 },
  { name: "Panamá", country: "PA", lat: 8.98, lng: -79.52, weight: 1 },
  { name: "Ciudad de México", country: "MX", lat: 19.43, lng: -99.13, weight: 1 },
  { name: "Miami", country: "US", lat: 25.76, lng: -80.19, weight: 1 },
  { name: "New York", country: "US", lat: 40.71, lng: -74.01, weight: 1 },
  { name: "Chicago", country: "US", lat: 41.88, lng: -87.63, weight: 1 },
  { name: "Los Angeles", country: "US", lat: 34.05, lng: -118.24, weight: 1 },
  { name: "Toronto", country: "CA", lat: 43.65, lng: -79.38, weight: 1 },
  { name: "Vancouver", country: "CA", lat: 49.28, lng: -123.12, weight: 1 },
  { name: "Lisboa", country: "PT", lat: 38.72, lng: -9.14, weight: 1 },
  { name: "Porto", country: "PT", lat: 41.15, lng: -8.61, weight: 1 },
  { name: "Madrid", country: "ES", lat: 40.42, lng: -3.7, weight: 1 },
  { name: "Barcelona", country: "ES", lat: 41.39, lng: 2.17, weight: 1 },
  { name: "Paris", country: "FR", lat: 48.86, lng: 2.35, weight: 1 },
  { name: "London", country: "GB", lat: 51.51, lng: -0.13, weight: 1 },
  { name: "Dublin", country: "IE", lat: 53.35, lng: -6.26, weight: 1 },
  { name: "Amsterdam", country: "NL", lat: 52.37, lng: 4.9, weight: 1 },
  { name: "Berlin", country: "DE", lat: 52.52, lng: 13.4, weight: 1 },
  { name: "Zürich", country: "CH", lat: 47.38, lng: 8.54, weight: 1 },
  { name: "Milano", country: "IT", lat: 45.46, lng: 9.19, weight: 1 },
  { name: "Roma", country: "IT", lat: 41.9, lng: 12.5, weight: 1 },
  { name: "Warszawa", country: "PL", lat: 52.23, lng: 21.01, weight: 1 },
  { name: "Stockholm", country: "SE", lat: 59.33, lng: 18.07, weight: 1 },
  { name: "İstanbul", country: "TR", lat: 41.01, lng: 28.98, weight: 1 },
  { name: "Casablanca", country: "MA", lat: 33.57, lng: -7.59, weight: 1 },
  { name: "Lagos", country: "NG", lat: 6.52, lng: 3.38, weight: 1 },
  { name: "Cairo", country: "EG", lat: 30.04, lng: 31.24, weight: 1 },
  { name: "Nairobi", country: "KE", lat: -1.29, lng: 36.82, weight: 1 },
  { name: "Luanda", country: "AO", lat: -8.84, lng: 13.23, weight: 1 },
  { name: "Maputo", country: "MZ", lat: -25.97, lng: 32.57, weight: 1 },
  { name: "Johannesburg", country: "ZA", lat: -26.2, lng: 28.05, weight: 1 },
  { name: "Dubai", country: "AE", lat: 25.2, lng: 55.27, weight: 1 },
  { name: "Tel Aviv", country: "IL", lat: 32.09, lng: 34.78, weight: 1 },
  { name: "Mumbai", country: "IN", lat: 19.08, lng: 72.88, weight: 1 },
  { name: "Bangkok", country: "TH", lat: 13.76, lng: 100.5, weight: 1 },
  { name: "Singapore", country: "SG", lat: 1.35, lng: 103.82, weight: 1 },
  { name: "Jakarta", country: "ID", lat: -6.21, lng: 106.85, weight: 1 },
  { name: "Hong Kong", country: "HK", lat: 22.32, lng: 114.17, weight: 1 },
  { name: "Shanghai", country: "CN", lat: 31.23, lng: 121.47, weight: 1 },
  { name: "Seoul", country: "KR", lat: 37.57, lng: 126.98, weight: 1 },
  { name: "Tokyo", country: "JP", lat: 35.68, lng: 139.69, weight: 1 },
  { name: "Sydney", country: "AU", lat: -33.87, lng: 151.21, weight: 1 },
  { name: "Melbourne", country: "AU", lat: -37.81, lng: 144.96, weight: 1 },
  { name: "Auckland", country: "NZ", lat: -36.85, lng: 174.76, weight: 1 },
];

/** Cidade pelo nome (o `region` de cada `LiveEvent`). */
export const LIVE_REGION_BY_NAME: Record<string, LiveRegion> = Object.fromEntries(LIVE_REGIONS.map((region) => [region.name, region]));

const TOTAL_WEIGHT = LIVE_REGIONS.reduce((sum, region) => sum + region.weight, 0);

function pickRegion() {
  let roll = Math.random() * TOTAL_WEIGHT;
  for (const region of LIVE_REGIONS) {
    roll -= region.weight;
    if (roll <= 0) return region;
  }
  return LIVE_REGIONS[0];
}

// Por enquanto mockado: valor entre R$ 5 e R$ 5.000, concentrado nos tíquetes baixos, sempre em centavos.
function randomAmount() {
  return Math.round(500 * Math.pow(1000, Math.random() ** 1.6));
}

let nextId = 1;

// Por enquanto mockado: ritmo médio de transações por segundo de cada tipo e a fração que falha.
const MOCK_RATE_PER_SECOND = { charge: 30, payout: 10 } as const;
const MOCK_FAILURE_RATE = 0.08;

/** Sorteia quantas chegadas houve num intervalo com média `lambda` (processo de Poisson, método de Knuth). */
function poisson(lambda: number) {
  const limit = Math.exp(-lambda);
  let count = 0;
  let product = Math.random();
  while (product > limit) {
    count++;
    product *= Math.random();
  }
  return count;
}

/** Gera as transações fictícias de um intervalo de `ms` (enquanto a home não recebe o fluxo real do servidor). */
export function mockLiveBatch(at: number, ms: number): LiveEvent[] {
  const batch: LiveEvent[] = [];
  for (const kind of ["charge", "payout"] as const) {
    const arrivals = poisson((MOCK_RATE_PER_SECOND[kind] * ms) / 1000);
    for (let i = 0; i < arrivals; i++) {
      const status = Math.random() < MOCK_FAILURE_RATE ? "failed" : "succeeded";
      batch.push({ id: nextId++, region: pickRegion().name, kind, amount: randomAmount(), status, at });
    }
  }
  return batch;
}

/**
 * Etapas do fluxo de uma requisição no mapa, em ordem (ms): o tooltip abre na cidade como um intent em processamento,
 * a requisição vai até o cliente e dele até o servidor, o servidor processa, a resposta volta ao cliente e à cidade,
 * o tooltip mostra o resultado (sucesso ou falha) e tudo esmaece.
 */
export const FLOW_STEPS = {
  intent: 450,
  toClient: 500,
  toServer: 750,
  processing: 380,
  backToClient: 750,
  backToUser: 500,
  result: 1_000,
  fade: 400,
} as const;

/** Duração total de um fluxo (ms). */
export const FLOW_DURATION = Object.values(FLOW_STEPS).reduce((sum, ms) => sum + ms, 0);

/**
 * Quantos fluxos ao mesmo tempo no mapa, o intervalo mínimo entre o início de dois e a distância mínima (graus de
 * lat/lng) entre a cidade de um fluxo e as dos tooltips abertos para ele também abrir tooltip; perto de um tooltip
 * aberto o fluxo roda só com o traço e a partícula, sem encavalar.
 */
export const MAX_FLOWS = 10;
export const FLOW_GAP_MS = 350;
const TOOLTIP_SEPARATION_DEG = 28;

/** Transação com o fluxo da requisição em andamento no mapa; `tooltip` diz se ela mostra o tooltip do intent. */
export type LiveFlow = LiveEvent & { tooltip: boolean };

/** Se a cidade de `event` está longe o bastante das cidades dos fluxos `flows`. */
export function farFromFlows(event: LiveEvent, flows: LiveEvent[]) {
  const region = LIVE_REGION_BY_NAME[event.region];
  return flows.every((flow) => {
    const other = LIVE_REGION_BY_NAME[flow.region];
    return Math.hypot(region.lat - other.lat, region.lng - other.lng) >= TOOLTIP_SEPARATION_DEG;
  });
}
