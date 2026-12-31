import { MAP_WIDTH, projectToGrid } from "@/lib/world-map";
import { WORLD_GRID } from "@/lib/world-dots";

/** Cliente (usa o gateway para receber e pagar) ou parceiro (integração, provedor, revenda). */
export type PartnerKind = "client" | "partner";

/** Onde está um cliente ou parceiro no mapa da home: nome próprio, cidade, país (ISO 3166) e coordenadas. */
export type PartnerLocation = {
  id: string;
  name: string;
  kind: PartnerKind;
  city: string;
  country: string;
  lat: number;
  lng: number;
};

/** Servidor do gateway num continente: cidade, país (ISO 3166) e coordenadas. */
export type ServerLocation = { id: string; city: string; country: string; lat: number; lng: number };

/** Ponto em coordenadas da grade do mapa. */
export type GridPoint = { x: number; y: number };

// no protótipo, nomes fictícios: troque pela lista real de clientes e parceiros (ou por uma prop vinda do servidor);
// espalhados pelo mundo e, de propósito, fora das cidades das transações e dos servidores (o traço até eles aparece)
/** Clientes e parceiros marcados no mapa da home. */
export const PARTNER_LOCATIONS: PartnerLocation[] = [
  // Brasil: clientes nas cinco regiões
  { id: "vitoria", name: "Vela Commerce", kind: "client", city: "Vitória", country: "BR", lat: -20.32, lng: -40.34 },
  { id: "uberlandia", name: "Serra Digital", kind: "client", city: "Uberlândia", country: "BR", lat: -18.92, lng: -48.28 },
  { id: "joinville", name: "Pinhal Store", kind: "client", city: "Joinville", country: "BR", lat: -26.3, lng: -48.85 },
  { id: "londrina", name: "Aurora Market", kind: "client", city: "Londrina", country: "BR", lat: -23.31, lng: -51.16 },
  { id: "campo-grande", name: "Pantanal Pay", kind: "client", city: "Campo Grande", country: "BR", lat: -20.44, lng: -54.65 },
  { id: "sao-luis", name: "Jangada Store", kind: "client", city: "São Luís", country: "BR", lat: -2.53, lng: -44.3 },
  { id: "teresina", name: "Sertão Shop", kind: "client", city: "Teresina", country: "BR", lat: -5.09, lng: -42.8 },
  { id: "pelotas", name: "Pampa Shop", kind: "client", city: "Pelotas", country: "BR", lat: -31.77, lng: -52.34 },
  { id: "santarem", name: "Tapajós Pay", kind: "client", city: "Santarém", country: "BR", lat: -2.44, lng: -54.71 },
  { id: "porto-velho", name: "Madeira Market", kind: "client", city: "Porto Velho", country: "BR", lat: -8.76, lng: -63.9 },
  { id: "palmas", name: "Jalapão Store", kind: "client", city: "Palmas", country: "BR", lat: -10.18, lng: -48.33 },
  { id: "petrolina", name: "São Francisco Co.", kind: "client", city: "Petrolina", country: "BR", lat: -9.39, lng: -40.5 },
  { id: "maceio", name: "Pajuçara Shop", kind: "client", city: "Maceió", country: "BR", lat: -9.67, lng: -35.74 },
  { id: "rondonopolis", name: "Cerrado Trade", kind: "client", city: "Rondonópolis", country: "BR", lat: -16.47, lng: -54.64 },
  { id: "ribeirao", name: "Mogiana Digital", kind: "client", city: "Ribeirão Preto", country: "BR", lat: -21.18, lng: -47.81 },
  { id: "sao-jose", name: "Mantiqueira Labs", kind: "client", city: "São José dos Campos", country: "BR", lat: -23.18, lng: -45.88 },
  { id: "maringa", name: "Ingá Commerce", kind: "client", city: "Maringá", country: "BR", lat: -23.42, lng: -51.94 },
  { id: "caxias", name: "Serra Gaúcha Co.", kind: "client", city: "Caxias do Sul", country: "BR", lat: -29.17, lng: -51.18 },
  { id: "planalto", name: "Planalto Pay", kind: "partner", city: "Brasília", country: "BR", lat: -15.79, lng: -47.88 },
  { id: "mare", name: "Maré Tech", kind: "partner", city: "Recife", country: "BR", lat: -8.05, lng: -34.88 },
  // América Latina
  { id: "rosario", name: "Río de la Plata", kind: "client", city: "Rosario", country: "AR", lat: -32.95, lng: -60.64 },
  { id: "valparaiso", name: "Pacífico Retail", kind: "client", city: "Valparaíso", country: "CL", lat: -33.05, lng: -71.62 },
  { id: "medellin", name: "Andes Retail", kind: "client", city: "Medellín", country: "CO", lat: 6.24, lng: -75.58 },
  { id: "guadalajara", name: "Zócalo Pagos", kind: "client", city: "Guadalajara", country: "MX", lat: 20.67, lng: -103.35 },
  // América do Norte
  { id: "boston", name: "Hudson Goods", kind: "client", city: "Boston", country: "US", lat: 42.36, lng: -71.06 },
  { id: "atlanta", name: "Peachtree Supply", kind: "client", city: "Atlanta", country: "US", lat: 33.75, lng: -84.39 },
  { id: "austin", name: "Lone Star Labs", kind: "client", city: "Austin", country: "US", lat: 30.27, lng: -97.74 },
  { id: "san-francisco", name: "Bayline Co.", kind: "client", city: "San Francisco", country: "US", lat: 37.77, lng: -122.42 },
  { id: "montreal", name: "Mont-Royal Market", kind: "client", city: "Montréal", country: "CA", lat: 45.5, lng: -73.57 },
  { id: "brickell", name: "Brickell Partners", kind: "partner", city: "Miami", country: "US", lat: 25.76, lng: -80.19 },
  // Europa
  { id: "sevilla", name: "Gran Vía Shop", kind: "client", city: "Sevilla", country: "ES", lat: 37.39, lng: -5.98 },
  { id: "lyon", name: "Rhône Commerce", kind: "client", city: "Lyon", country: "FR", lat: 45.76, lng: 4.84 },
  { id: "manchester", name: "Thames Trade", kind: "client", city: "Manchester", country: "GB", lat: 53.48, lng: -2.24 },
  { id: "munich", name: "Isar Handel", kind: "client", city: "München", country: "DE", lat: 48.14, lng: 11.58 },
  { id: "copenhagen", name: "Nordhavn Goods", kind: "client", city: "København", country: "DK", lat: 55.68, lng: 12.57 },
  { id: "athens", name: "Agora Pay", kind: "client", city: "Athens", country: "GR", lat: 37.98, lng: 23.73 },
  { id: "tejo", name: "Tejo Labs", kind: "partner", city: "Lisboa", country: "PT", lat: 38.72, lng: -9.14 },
  // Oriente Médio e África
  { id: "riyadh", name: "Najd Retail", kind: "client", city: "Riyadh", country: "SA", lat: 24.71, lng: 46.68 },
  { id: "accra", name: "Gold Coast Market", kind: "client", city: "Accra", country: "GH", lat: 5.6, lng: -0.19 },
  { id: "cape-town", name: "Table Bay Co.", kind: "client", city: "Cape Town", country: "ZA", lat: -33.92, lng: 18.42 },
  { id: "addis", name: "Highland Pay", kind: "client", city: "Addis Ababa", country: "ET", lat: 9.03, lng: 38.74 },
  { id: "dubai", name: "Creek Partners", kind: "partner", city: "Dubai", country: "AE", lat: 25.2, lng: 55.27 },
  // Ásia e Oceania
  { id: "bengaluru", name: "Garden City Tech", kind: "client", city: "Bengaluru", country: "IN", lat: 12.97, lng: 77.59 },
  { id: "kuala-lumpur", name: "Marina Bay Co.", kind: "client", city: "Kuala Lumpur", country: "MY", lat: 3.14, lng: 101.69 },
  { id: "manila", name: "Pasig Supply", kind: "client", city: "Manila", country: "PH", lat: 14.6, lng: 120.98 },
  { id: "taipei", name: "Formosa Goods", kind: "client", city: "Taipei", country: "TW", lat: 25.03, lng: 121.57 },
  { id: "osaka", name: "Sakura Mart", kind: "client", city: "Osaka", country: "JP", lat: 34.69, lng: 135.5 },
  { id: "brisbane", name: "Harbour Supply", kind: "client", city: "Brisbane", country: "AU", lat: -27.47, lng: 153.03 },
  { id: "perth", name: "Swan River Co.", kind: "client", city: "Perth", country: "AU", lat: -31.95, lng: 115.86 },
];

// no protótipo, regiões ilustrativas: troque pelas regiões reais onde o gateway roda
/** Servidores do gateway nos principais continentes (sem África). */
export const SERVER_LOCATIONS: ServerLocation[] = [
  { id: "sa-east", city: "São Paulo", country: "BR", lat: -23.55, lng: -46.63 },
  { id: "us-east", city: "Virginia", country: "US", lat: 38.95, lng: -77.45 },
  { id: "eu-central", city: "Frankfurt", country: "DE", lat: 50.11, lng: 8.68 },
  { id: "ap-southeast", city: "Singapore", country: "SG", lat: 1.35, lng: 103.82 },
  { id: "ap-sydney", city: "Sydney", country: "AU", lat: -33.87, lng: 151.21 },
];

/** Clientes/parceiros e servidores já projetados na grade do mapa. */
export const PARTNER_POINTS = PARTNER_LOCATIONS.map((location) => ({ ...location, ...projectToGrid(location.lat, location.lng) }));
export const SERVER_POINTS = SERVER_LOCATIONS.map((location) => ({ ...location, ...projectToGrid(location.lat, location.lng) }));
const CLIENT_POINTS = PARTNER_POINTS.filter((point) => point.kind === "client");

/** Posição na grade → % do contêiner do mapa (para elementos HTML posicionados sobre ele). */
export function gridToPercent({ x, y }: GridPoint) {
  return { left: `${(x / MAP_WIDTH) * 100}%`, top: `${(y / WORLD_GRID.rows) * 100}%` };
}

/** Clientes até este fator da distância do mais próximo entram no sorteio (os traços variam sem cruzar o mundo). */
const NEAR_FACTOR = 1.8;
/** Clientes mais perto que isso (células) da transação ficam de fora: o traço até eles não apareceria. */
const MIN_HOP = 1.5;

/**
 * Caminho de uma requisição: do ponto da transação até um cliente próximo (sorteado entre os vizinhos, para os traços
 * variarem) e dele até o servidor mais próximo do cliente.
 */
export function requestRoute(from: GridPoint) {
  const distance = (a: GridPoint, b: GridPoint) => Math.hypot(a.x - b.x, a.y - b.y);
  const sorted = CLIENT_POINTS.map((point) => ({ point, d: distance(point, from) }))
    .filter(({ d }) => d >= MIN_HOP)
    .sort((a, b) => a.d - b.d);
  const near = sorted.filter(({ d }) => d <= sorted[0].d * NEAR_FACTOR);
  const client = near[Math.floor(Math.random() * near.length)].point;
  const server = SERVER_POINTS.reduce((best, point) => (distance(point, client) < distance(best, client) ? point : best));
  return { client, server };
}
