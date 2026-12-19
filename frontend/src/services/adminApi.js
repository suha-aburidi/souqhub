const demoData = {
  customers: 2450,

  merchants: [
    {
      id: 1,
      name: "TechZone",
      category: "Electronics",
      products: 420,
      orders: 850,
      status: "Active",
    },
    {
      id: 2,
      name: "Urban Style",
      category: "Fashion",
      products: 310,
      orders: 620,
      status: "Active",
    },
    {
      id: 3,
      name: "Home Essentials",
      category: "Home",
      products: 254,
      orders: 480,
      status: "Active",
    },
    {
      id: 4,
      name: "Book Corner",
      category: "Books",
      products: 180,
      orders: 290,
      status: "Inactive",
    },
    {
      id: 5,
      name: "Sport Hub",
      category: "Sports",
      products: 120,
      orders: 340,
      status: "Active",
    },
  ],

  weeklyOrders: [
    { day: "Mon", orders: 120 },
    { day: "Tue", orders: 180 },
    { day: "Wed", orders: 145 },
    { day: "Thu", orders: 240 },
    { day: "Fri", orders: 195 },
    { day: "Sat", orders: 290 },
    { day: "Sun", orders: 260 },
  ],

  services: [
    { name: "Express API", type: "Backend" },
    { name: "MySQL", type: "Database" },
    { name: "Redis", type: "Cache" },
    { name: "Elasticsearch", type: "Search Engine" },
    { name: "Kibana", type: "Monitoring" },
  ],
};

export async function getAdminDashboard() {
  return structuredClone(demoData);
}