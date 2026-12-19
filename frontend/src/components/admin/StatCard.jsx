export default function StatCard({ title, value, icon }) {
  return (
    <article className="sh-stat-card">
      <span className="sh-stat-icon" aria-hidden="true">
        {icon}
      </span>

      <p>{title}</p>

      <h2>{value.toLocaleString("en-US")}</h2>
    </article>
  );
}