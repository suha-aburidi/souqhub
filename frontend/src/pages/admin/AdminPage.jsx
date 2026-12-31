import { useCallback, useEffect, useState } from "react";
import {
  Routes,
  Route,
  NavLink,
  Link,
  useParams,
} from "react-router-dom";

import { useAuth } from "../../auth/session";
import StatCard from "../../components/admin/StatCard";

import {
  getAdminDashboard,
  getAdminMerchants,
  getAdminMerchant,
  updateAdminMerchantStatus,
  getAdminOrdersSummary,
  getAdminSystemHealth,
} from "../../services/adminApi";

import "./AdminPage.css";

function useAdminResource(loader) {
  const { accessToken } = useAuth();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    loader(accessToken, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult({
            loader,
            accessToken,
            revision,
            data,
          });
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({
            loader,
            accessToken,
            revision,
            error: error.message,
          });
        }
      });

    return () => controller.abort();
  }, [loader, accessToken, revision]);

  const current =
    result?.loader === loader &&
    result?.accessToken === accessToken &&
    result?.revision === revision
      ? result
      : null;

  return {
    data: current?.data,
    error: current?.error,
    loading: !current,
    reload: () => setRevision((value) => value + 1),
  };
}

function PageHeading({ title, description }) {
  return (
    <div className="sh-heading">
      <h1>{title}</h1>
      <p>{description}</p>
    </div>
  );
}

function ResourceState({ resource }) {
  if (resource.loading) {
    return (
      <section className="sh-panel" aria-live="polite">
        Loading data...
      </section>
    );
  }

  if (resource.error) {
    return (
      <section className="sh-panel" role="alert">
        <p className="sh-error">{resource.error}</p>

        <button
          className="sh-button"
          onClick={resource.reload}
        >
          Try again
        </button>
      </section>
    );
  }

  return null;
}

function StatusBadge({ status }) {
  const active =
    status === "active" || status === "Healthy";

  const label =
    status === "active"
      ? "Active"
      : status === "disabled"
        ? "Disabled"
        : status;

  return (
    <span
      className={`sh-badge ${
        active ? "sh-active" : "sh-inactive"
      }`}
    >
      {label}
    </span>
  );
}

function OrdersChart({ orders }) {
  const maximum = Math.max(
    1,
    ...orders.map((item) => Number(item.orders))
  );

  return (
    <section className="sh-panel">
      <h2>Orders — Last 7 Days</h2>

      <div className="sh-chart">
        {orders.map((item) => (
          <div
            className="sh-chart-column"
            key={item.date || item.day}
          >
            <strong>{item.orders}</strong>

            <div
              className="sh-chart-bar"
              style={{
                height: `${
                  (Number(item.orders) / maximum) * 160
                }px`,
              }}
            />

            <span>{item.day}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Dashboard() {
  const resource = useAdminResource(getAdminDashboard);

  return (
    <>
      <PageHeading
        title="Platform Overview"
        description="Monitor marketplace activity and performance."
      />

      <ResourceState resource={resource} />

      {resource.data && (
        <>
          <div className="sh-stats">
            <StatCard
              title="Merchant Accounts"
              value={Number(resource.data.statistics.merchants)}
              icon="🏪"
            />

            <StatCard
              title="Total Products"
              value={Number(resource.data.statistics.products)}
              icon="📦"
            />

            <StatCard
              title="Total Orders"
              value={Number(resource.data.statistics.orders)}
              icon="🛒"
            />

            <StatCard
              title="Customer Records"
              value={Number(resource.data.statistics.customers)}
              icon="👥"
            />
          </div>

          <OrdersChart orders={resource.data.weeklyOrders} />
        </>
      )}

      <section className="sh-panel">
        <h2>Quick Access</h2>

        <div className="sh-toolbar">
          <Link to="/admin/merchants">
            Manage merchant accounts
          </Link>

          <Link to="/admin/monitoring">
            Check system health
          </Link>

          <Link to="/admin/statistics">
            View order statistics
          </Link>
        </div>
      </section>
    </>
  );
}

function Merchants() {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const limit = 50;

  const loader = useCallback(
    (token, signal) =>
      getAdminMerchants(token, signal, {
        limit,
        offset: page * limit,
      }),
    [page]
  );

  const resource = useAdminResource(loader);

  const records = resource.data?.merchants || [];

  const filtered = records.filter((merchant) => {
    const query = search.trim().toLowerCase();

    return (
      (
        merchant.name.toLowerCase().includes(query) ||
        merchant.email.toLowerCase().includes(query)
      ) &&
      (status === "all" || merchant.status === status)
    );
  });

  return (
    <>
      <PageHeading
        title="Merchant Management"
        description="Manage authorized merchant accounts."
      />

      <ResourceState resource={resource} />

      {resource.data && (
        <section className="sh-panel">
          <div className="sh-toolbar">
            <input
              aria-label="Search current page"
              placeholder="Search this page by name or email..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              aria-label="Filter current page by status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>

          <p className="sh-muted">
            {filtered.length} displayed —{" "}
            {resource.data.total} total merchant accounts
          </p>

          <div className="sh-table-wrapper">
            <table className="sh-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Stores</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map((merchant) => (
                  <tr key={merchant.id}>
                    <td>{merchant.name}</td>
                    <td>{merchant.email}</td>
                    <td>{merchant.stores}</td>

                    <td>
                      <StatusBadge status={merchant.status} />
                    </td>

                    <td>
                      <Link
                        to={`/admin/merchants/${merchant.id}`}
                      >
                        View details
                      </Link>
                    </td>
                  </tr>
                ))}

                {!filtered.length && (
                  <tr>
                    <td colSpan={5}>
                      No merchant accounts found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="sh-pagination">
            <button
              className="sh-button"
              disabled={page === 0}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </button>

            <span>Page {page + 1}</span>

            <button
              className="sh-button"
              disabled={
                (page + 1) * limit >= resource.data.total
              }
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </button>
          </div>
        </section>
      )}
    </>
  );
}

function MerchantDetails() {
  const { id } = useParams();
  const { accessToken } = useAuth();

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const loader = useCallback(
    (token, signal) =>
      getAdminMerchant(token, id, signal),
    [id]
  );

  const resource = useAdminResource(loader);
  const merchant = resource.data?.merchant;

  async function changeStatus() {
    const nextStatus =
      merchant.status === "active"
        ? "disabled"
        : "active";

    if (!window.confirm(`Set account status to ${nextStatus}?`)) {
      return;
    }

    setSaving(true);
    setActionError("");
    setMessage("");

    try {
      await updateAdminMerchantStatus(
        accessToken,
        id,
        nextStatus
      );

      setMessage("Merchant account status updated.");
      resource.reload();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Link to="/admin/merchants">
        ← Back to merchants
      </Link>

      <PageHeading
        title={
          merchant
            ? `${merchant.firstName} ${merchant.lastName}`
            : "Merchant Details"
        }
        description="Manage merchant account information."
      />

      <ResourceState resource={resource} />

      {message && (
        <p className="sh-success" role="status">
          {message}
        </p>
      )}

      {actionError && (
        <p className="sh-error" role="alert">
          {actionError}
        </p>
      )}

      {merchant && (
        <>
          <div className="sh-stats">
            <StatCard
              title="Authorized Stores"
              value={merchant.stores.length}
              icon="🏪"
            />
          </div>

          <section className="sh-panel">
            <h2>Account Information</h2>

            <p>Merchant ID: {merchant.id}</p>
            <p>Email: {merchant.email}</p>

            <p>
              Status:{" "}
              <StatusBadge status={merchant.status} />
            </p>

            <button
              className="sh-button"
              disabled={saving}
              onClick={changeStatus}
            >
              {saving
                ? "Saving..."
                : merchant.status === "active"
                  ? "Disable Account"
                  : "Activate Account"}
            </button>
          </section>

          <section className="sh-panel">
            <h2>Store Access</h2>

            <div className="sh-table-wrapper">
              <table className="sh-table">
                <thead>
                  <tr>
                    <th>Tenant ID</th>
                    <th>Store ID</th>
                  </tr>
                </thead>

                <tbody>
                  {merchant.stores.map((store) => (
                    <tr key={store.storeId}>
                      <td>{store.tenantId}</td>
                      <td>{store.storeId}</td>
                    </tr>
                  ))}

                  {!merchant.stores.length && (
                    <tr>
                      <td colSpan={2}>
                        No store access assigned.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}

function Statistics() {
  const resource = useAdminResource(getAdminOrdersSummary);

  return (
    <>
      <PageHeading
        title="Platform Statistics"
        description="Order totals grouped by status and currency."
      />

      <ResourceState resource={resource} />

      {resource.data && (
        <section className="sh-panel">
          <h2>Order Summary</h2>

          <div className="sh-table-wrapper">
            <table className="sh-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Currency</th>
                  <th>Orders</th>
                  <th>Order Total</th>
                </tr>
              </thead>

              <tbody>
                {resource.data.orders.map((row) => (
                  <tr key={`${row.status}-${row.currency}`}>
                    <td>{row.status}</td>
                    <td>{row.currency}</td>
                    <td>{row.orderCount}</td>
                    <td>
                      {row.totalAmount} {row.currency}
                    </td>
                  </tr>
                ))}

                {!resource.data.orders.length && (
                  <tr>
                    <td colSpan={4}>No orders found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function Monitoring() {
  const resource = useAdminResource(getAdminSystemHealth);

  const services = resource.data?.services || [];

  return (
    <>
      <PageHeading
        title="System Monitoring"
        description="Live platform infrastructure health."
      />

      <ResourceState resource={resource} />

      {resource.data && (
        <section className="sh-panel">
          <div className="sh-section-heading">
            <h2>Service Health</h2>

            <button
              className="sh-button"
              onClick={resource.reload}
            >
              Refresh
            </button>
          </div>

          <p className="sh-muted">
            Last checked:{" "}
            {new Date(
              resource.data.checkedAt
            ).toLocaleString()}
          </p>

          <div className="sh-service-grid">
            {services.map((service) => (
              <article
                className="sh-service"
                key={service.name}
              >
                <h3>{service.name}</h3>
                <p>{service.type}</p>

                <StatusBadge status={service.status} />

                {service.version && (
                  <p>Version: {service.version}</p>
                )}

                {service.responseTimeMs !== undefined && (
                  <p>
                    Response time: {service.responseTimeMs} ms
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="sh-panel">
        <h2>Kibana Monitoring</h2>
        <p>View API requests, response times, and error analytics.</p>
<a
  className="sh-button"
  href="http://localhost:5601/app/dashboards#/view/4c543bdc-4419-4be7-b083-451b3f969937?_g=(filters:!(),refreshInterval:(pause:!t,value:60000),time:(from:now-24h,to:now))"
  target="_blank"
  rel="noopener noreferrer"
  style={{ display: "inline-block", marginTop: "12px", textDecoration: "none", color: "#ffffff", backgroundColor: "#0b655d", fontWeight: "600" }}
>
  Open Kibana Dashboard ↗
</a>
      </section>
    </>
  );
}

export default function AdminPage() {
  const { user } = useAuth();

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

          <span className="sh-demo">
            Admin — {user?.firstName}
          </span>
        </header>

        <Routes>
          <Route index element={<Dashboard />} />

          <Route
            path="merchants"
            element={<Merchants />}
          />

          <Route
            path="merchants/:id"
            element={<MerchantDetails />}
          />

          <Route
            path="statistics"
            element={<Statistics />}
          />

          <Route
            path="monitoring"
            element={<Monitoring />}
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