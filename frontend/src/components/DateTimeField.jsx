function splitDateTime(value) {
  if (!value) return { date: '', time: '' };
  const [date, timePart] = value.split('T');
  return { date: date || '', time: (timePart || '').slice(0, 5) };
}

export function mergeDateTime(date, time) {
  if (!date) return '';
  return `${date}T${time || '00:00'}`;
}

export default function DateTimeField({ label, value, onChange, required = false, minDate }) {
  const { date, time } = splitDateTime(value);

  return (
    <div className="field-label datetime-picker">
      <span className="datetime-picker-label">{label}</span>
      <div className="datetime-picker-inputs">
        <input
          type="date"
          value={date}
          min={minDate}
          onChange={(e) => onChange(mergeDateTime(e.target.value, time))}
          required={required}
          aria-label={`${label} — date`}
        />
        <input
          type="time"
          value={time}
          onChange={(e) => onChange(mergeDateTime(date, e.target.value))}
          required={required}
          aria-label={`${label} — time`}
        />
      </div>
    </div>
  );
}
