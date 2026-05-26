export default function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="stat-card">
      {Icon && (
        <span className="stat-card-icon" aria-hidden>
          <Icon />
        </span>
      )}
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
