// Snapshot floors for the reviewed + auto-ingested release.
// Verified baseline counts stay exact; total counts use these as floors so daily
// auto-ingestion can safely append verified-format official records without breaking CI.
export const counts = {
  verifiedSamples: 2243, samples: 2498, autoMin: 255,
  suppliers: 1951, shops: 2260, reports: 2440, sampleEdges: 2174,
  linked: 553, linkedBuyers: 515, linkedOrders: 589, linkedSuppliers: 481,
  tested: 547, testedOrders: 582, handled: 6, handledOrders: 7,
  all: 601, buyers: 562, orders: 652, known: 488,
  recent: 20, recentOrders: 22, linkedRecent: 17, history: 237, uncertain: 342, closed: 2,
  dated: 238, notDated: 336, ordersWithoutDates: 364, orders2026: 62, published2026: 137,
  longgang: 47, shenzhen: 181, miyun: 2,
  longgangSamples: 53, harbin: 5, seafood: 99, penalized: 26, sample2026: 641,
  smallBuyers: 152, smallSamples: 164, storeBuyers: 385, storeSamples: 440,
  linked2026: 44, linkedOrders2026: 46, zhengzhou: 27,
  pageSize: 36, eventsPage: 32,
}
