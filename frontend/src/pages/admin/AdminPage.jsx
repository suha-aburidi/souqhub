import { useEffect, useState } from "react";
import {
  Routes,
  Route,
  NavLink,
  Link,
  useParams,
} from "react-router-dom";

import StatCard from "../../components/admin/StatCard";
import { getAdminDashboard } from "../../services/adminApi";
import "./AdminPage.css";

function StatusBadge({ status }) {
  return (
    <span
      className={`sh-badge ${
        status === "Active" ? "sh-active" : "sh-inactive"
      }`}
    >
      {status}
    </span>
  );
}

function OrdersChart({ orders }) {
  const maximum = Math.max(
    1,
    ...orders.map((item) => item.orders)
  );

  return (
    <section className="sh-panel">
      <h2>Weekly Orders</h2>

      <div className="sh-chart">
        {orders.map((item) => (
          <div className="sh-chart-column" key={item.day}>
            <strong>{item.orders}</strong>

            <div
              className="sh-chart-bar"
              style={{
                height: `${(item.orders / maximum) * 160}px`,
              }}
            />

            <span>{item.day}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function MerchantTable({ merchants }) {
  return (
    <div className="sh-table-wrapper">
      <table className="sh-table">
        <thead>
          <tr>
            <th>Merchant</th>
            <th>Category</th>
            <th>Products</th>
            <th>Orders</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>

        <tbody>
          {merchants.map((merchant) => (
            <tr key={merchant.id}>
              <td>{merchant.name}</td>
              <td>{merchant.category}</td>
              <td>{merchant.products}</td>
              <td>{merchant.orders}</td>

              <td>
                <StatusBadge status={merchant.status} />
              </td>

              <td>
                <Link to={`/admin/merchants/${merchant.id}`}>
                  View details
                </Link>
              </td>
            </tr>
          ))}

          {merchants.length === 0 && (
            <tr>
              <td colSpan={6}>No merchants found.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Dashboard({ data }) {
  const totalProducts = data.merchants.reduce(
    (total, merchant) => total + merchant.products,
    0
  );

  const totalOrders = data.merchants.reduce(
    (total, merchant) => total + merchant.orders,
    0
  );

  return (
    <>
      <div className="sh-heading">
        <h1>Platform Overview</h1>
        <p>Monitor marketplace activity and performance.</p>
      </div>

      <div className="sh-stats">
        <StatCard
          title="Total Merchants"
          value={data.merchants.length}
          icon="🏪"
        />

        <StatCard
          title="Total Products"
          value={totalProducts}
          icon="📦"
        />

        <StatCard
          title="Total Orders"
          value={totalOrders}
          icon="🛒"
        />

        <StatCard
          title="Total Customers"
          value={data.customers}
          icon="👥"
        />
      </div>

      <OrdersChart orders={data.weeklyOrders} />

      <section className="sh-panel">
        <div className="sh-section-heading">
          <h2>Merchants</h2>
          <Link to="/admin/merchants">View all</Link>
        </div>

        <MerchantTable merchants={data.merchants.slice(0, 3)} />
      </section>
    </>
  );
}

function Merchants({ merchants }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");

  const filtered = merchants.filter((merchant) => {
    const query = search.trim().toLowerCase();

    const matchesSearch =
      merchant.name.toLowerCase().includes(query) ||
      merchant.category.toLowerCase().includes(query);

    const matchesStatus =
      status === "All" || merchant.status === status;

    return matchesSearch && matchesStatus;
  });

  return (
    <>
      <div className="sh-heading">
        <h1>Merchant Management</h1>
        <p>Browse and manage marketplace merchants.</p>
      </div>

      <section className="sh-panel">
        <div className="sh-toolbar">
          <input
            aria-label="Search merchants"
            placeholder="Search merchants..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            aria-label="Filter merchants by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="All">All statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>

        <p>{filtered.length} merchants found</p>

        <MerchantTable merchants={filtered} />
      </section>
    </>
  );
}

function MerchantDetails({ merchants, onToggle }) {
  const { id } = useParams();

  const merchant = merchants.find(
    (item) => String(item.id) === id
  );

  if (!merchant) {
    return (
      <section className="sh-panel">
        <h2>Merchant not found</h2>
        <Link to="/admin/merchants">Back to merchants</Link>
      </section>
    );
  }

  return (
    <>
      <Link to="/admin/merchants">← Back to merchants</Link>

      <div className="sh-heading">
        <h1>{merchant.name}</h1>
        <p>Merchant Details</p>
      </div>

      <div className="sh-stats">
        <StatCard
          title="Products"
          value={merchant.products}
          icon="📦"
        />

        <StatCard
          title="Orders"
          value={merchant.orders}
          icon="🛒"
        />
      </div>

      <section className="sh-panel">
        <h2>Merchant Information</h2>

        <p>Merchant ID: {merchant.id}</p>
        <p>Category: {merchant.category}</p>

        <p>
          Status: <StatusBadge status={merchant.status} />
        </p>

        <button
          className="sh-button"
          onClick={() => {
            if (window.confirm("Change demo merchant status?")) {
              onToggle(merchant.id);
            }
          }}
        >
          {merchant.status === "Active"
            ? "Deactivate Merchant"
            : "Activate Merchant"}
        </button>

        <p className="sh-muted">
          Demo only. Changes are not saved to MySQL.
        </p>
      </section>
    </>
  );
}

function Statistics({ data }) {
  const weeklyTotal = data.weeklyOrders.reduce(
    (total, item) => total + item.orders,
    0
  );

  const activeMerchants = data.merchants.filter(
    (merchant) => merchant.status === "Active"
  ).length;

  return (
    <>
      <div className="sh-heading">
        <h1>Platform Statistics</h1>
        <p>Marketplace activity and merchant statistics.</p>
      </div>

      <div className="sh-stats">
        <StatCard
          title="Weekly Orders"
          value={weeklyTotal}
          icon="📊"
        />

        <StatCard
          title="Active Merchants"
          value={activeMerchants}
          icon="🏪"
        />

        <StatCard
          title="Inactive Merchants"
          value={data.merchants.length - activeMerchants}
          icon="👤"
        />
      </div>

      <OrdersChart orders={data.weeklyOrders} />
    </>
  );
}

function Monitoring({ services }) {
  return (
    <>
      <div className="sh-heading">
        <h1>System Monitoring</h1>
        <p>Monitor platform infrastructure and service health.</p>
      </div>

      <section className="sh-panel">
        <h2>Service Health</h2>

        <p className="sh-muted">
          Live health checks have not been configured yet.
        </p>

        <div className="sh-service-grid">
          {services.map((service) => (
            <article
              className="sh-service"
              key={service.name}
            >
              <h3>{service.name}</h3>
              <p>{service.type}</p>

              <span className="sh-badge sh-inactive">
                Not monitored
              </span>
            </article>
          ))}
        </div>
      </section>

      <section className="sh-panel">
        <h2>Kibana Monitoring</h2>
        <p>
          Request logs, error rates and response times
          will be available after monitoring integration.
        </p>
      </section>
    </>
  );
}

export default function AdminPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getAdminDashboard()
      .then(setData)
      .catch(() => setError("Unable to load dashboard."));
  }, []);

  function toggleMerchant(id) {
    setData((previous) => ({
      ...previous,
      merchants: previous.merchants.map((merchant) =>
        merchant.id === id
          ? {
              ...merchant,
              status:
                merchant.status === "Active"
                  ? "Inactive"
                  : "Active",
            }
          : merchant
      ),
    }));
  }

  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Loading administration...</p>;

  return (
    <div className="sh-admin">
      <aside className="sh-sidebar">
        <div className="sh-brand">SouqHub</div>
        <p>Administration</p>

        <div className="sh-navigation">
          <NavLink to="/admin" end>
            Overview
          </NavLink>

          <NavLink to="/admin/merchants">
            Merchants
          </NavLink>

          <NavLink to="/admin/statistics">
            Statistics
          </NavLink>

          <NavLink to="/admin/monitoring">
            Monitoring
          </NavLink>
        </div>
      </aside>

      <main className="sh-main">
        <header className="sh-topbar">
          <span>Administration Workspace</span>
          <span className="sh-demo">Demo Data</span>
        </header>

        <Routes>
          <Route index element={<Dashboard data={data} />} />

          <Route
            path="merchants"
            element={<Merchants merchants={data.merchants} />}
          />

          <Route
            path="merchants/:id"
            element={
              <MerchantDetails
                merchants={data.merchants}
                onToggle={toggleMerchant}
              />
            }
          />

          <Route
            path="statistics"
            element={<Statistics data={data} />}
          />

          <Route
            path="monitoring"
            element={<Monitoring services={data.services} />}
          />

          <Route
            path="*"
            element={
              <section className="sh-panel">
                <h2>Page not found</h2>
                <Link to="/admin">Back to dashboard</Link>
              </section>
            }
          />
        </Routes>
      </main>
    </div>
  );
}