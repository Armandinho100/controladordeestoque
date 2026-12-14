import type { Part, Vehicle } from "./types";

/**
 * DADOS DE EXEMPLO para desenvolvimento e demonstração.
 * Códigos, marcas e aplicações por veículo são ilustrativos e NÃO devem ser
 * usados como catálogo real de compatibilidade.
 */
const gol: Vehicle = { make: "VW", model: "Gol", engine: "1.0", yearFrom: 2008, yearTo: 2013 };
const palio: Vehicle = { make: "Fiat", model: "Palio", engine: "1.0", yearFrom: 2008, yearTo: 2016 };
const onix: Vehicle = { make: "Chevrolet", model: "Onix", engine: "1.4", yearFrom: 2013, yearTo: 2019 };

export const seedParts: Part[] = [
  {
    id: "p1", sku: "PST-0412", name: "Pastilha de freio dianteira", brand: "Fras-le",
    oem: ["5U0698151"], barcode: "7890000004121", shelf: "C3-P2",
    cost: 52, price: 89.9, stock: 8, minStock: 4, applications: [gol], equivalentIds: ["p2", "p3"],
  },
  {
    id: "p2", sku: "PST-0418", name: "Pastilha de freio dianteira", brand: "Cobreq",
    oem: ["5U0698151A"], barcode: "7890000004183", shelf: "C3-P2",
    cost: 41, price: 74.9, stock: 3, minStock: 4, applications: [gol], equivalentIds: ["p1", "p3"],
  },
  {
    id: "p3", sku: "PST-0425", name: "Pastilha de freio dianteira", brand: "TRW",
    oem: ["5U0698151B"], barcode: "7890000004251", shelf: "C3-P3",
    cost: 70, price: 112, stock: 0, minStock: 3, applications: [gol], equivalentIds: ["p1", "p2"],
  },
  {
    id: "p4", sku: "DSC-0231", name: "Disco de freio dianteiro (par)", brand: "Fremax",
    oem: ["6Q0615301"], barcode: "7890000002317", shelf: "C3-P4",
    cost: 140, price: 219, stock: 5, minStock: 2, applications: [gol], equivalentIds: [],
  },
  {
    id: "p5", sku: "FLU-0107", name: "Fluido de freio DOT 4 500 ml", brand: "Varga",
    oem: [], barcode: "7890000001075", shelf: "B1-P1",
    cost: 11, price: 21.9, stock: 24, minStock: 10, applications: [gol, palio, onix], equivalentIds: [],
  },
  {
    id: "p6", sku: "FIL-0310", name: "Filtro de óleo", brand: "Tecfil",
    oem: ["PSL140"], barcode: "7890000003101", shelf: "A2-P1",
    cost: 14, price: 29.9, stock: 2, minStock: 12, applications: [gol, palio], equivalentIds: [],
  },
  {
    id: "p7", sku: "VEL-0088", name: "Vela de ignição", brand: "NGK",
    oem: ["BKR6E"], barcode: "7890000000880", shelf: "A1-P3",
    cost: 16, price: 34.5, stock: 5, minStock: 16, applications: [gol, palio], equivalentIds: [],
  },
  {
    id: "p8", sku: "COR-0154", name: "Correia dentada", brand: "Gates",
    oem: ["5504"], barcode: "7890000001549", shelf: "D1-P2",
    cost: 48, price: 92, stock: 1, minStock: 4, applications: [gol], equivalentIds: [],
  },
  {
    id: "p9", sku: "AMT-0971", name: "Amortecedor traseiro", brand: "Cofap",
    oem: ["GP32511"], barcode: "7890000009711", shelf: "E2-P1",
    cost: 190, price: 310, stock: 4, minStock: 2, applications: [palio], equivalentIds: [],
  },
  {
    id: "p10", sku: "BMB-0422", name: "Bomba d'água", brand: "Nakata",
    oem: ["NKBA1"], barcode: "7890000004229", shelf: "D2-P1",
    cost: 96, price: 168, stock: 3, minStock: 2, applications: [onix], equivalentIds: [],
  },
  {
    id: "p11", sku: "EMB-0067", name: "Kit de embreagem", brand: "Sachs",
    oem: ["6290"], barcode: "7890000000675", shelf: "E1-P1",
    cost: 410, price: 640, stock: 4, minStock: 1, applications: [onix], equivalentIds: [],
  },
];
