const MAX_LABEL_LENGTH = 40;

// A swatch with a tool (a colour or mute) is a button that picks that
// tool for marking dates; the others only show the colour.
//
function LegendRow(props) {
  const { swatchClass, name, tool, activeTool, onToolSelect, children } = props;

  const toolLabel = tool === "mute" ? "Mute dates" : `Mark dates with ${name}`;

  return (
    <li className="legend-row">
      {tool ? (
        <button
          type="button"
          className={`legend-swatch legend-swatch-button ${swatchClass}`}
          aria-label={toolLabel}
          title={toolLabel}
          aria-pressed={activeTool === tool}
          onClick={() => onToolSelect(tool)}
        />
      ) : (
        <span
          className={`legend-swatch ${swatchClass}`}
          role="img"
          aria-label={name}
          title={name}
        />
      )}
      {children}
    </li>
  );
}

function EditableRow(props) {
  const { id, name, swatchClass, labels, onLabelChange } = props;

  return (
    <LegendRow
      swatchClass={swatchClass}
      name={name}
      tool={id}
      activeTool={props.activeTool}
      onToolSelect={props.onToolSelect}
    >
      <input
        type="text"
        className="legend-input"
        aria-label={`What ${name.toLowerCase()} means`}
        placeholder={`${name}: add meaning`}
        maxLength={MAX_LABEL_LENGTH}
        value={labels[id] || ""}
        title={labels[id] || undefined}
        onChange={(evt) => onLabelChange(id, evt.target.value)}
      />
    </LegendRow>
  );
}

export default function Legend(props) {
  const {
    colours,
    showMuted,
    labels,
    intervalText,
    showToday,
    onLabelChange,
    activeTool,
    onToolSelect,
    onHide,
  } = props;
  const hasMarks = colours.length > 0 || showMuted;

  return (
    <section className="legend" aria-labelledby="cal-legend-heading">
      <div className="panel-header">
        <h3 id="cal-legend-heading">Legend</h3>
        <button type="button" className="link-button" onClick={onHide}>
          Hide
        </button>
      </div>
      {!hasMarks && (
        <p className="legend-empty">
          Colours and Muted appear here once you use them on a date.
        </p>
      )}
      <ul className="legend-list">
        {colours.map((colour) => (
          <EditableRow
            key={colour.id}
            id={colour.id}
            name={colour.label}
            swatchClass={`mark-swatch-${colour.id}`}
            labels={labels}
            onLabelChange={onLabelChange}
            activeTool={activeTool}
            onToolSelect={onToolSelect}
          />
        ))}
        {showMuted && (
          <EditableRow
            id="mute"
            name="Muted"
            swatchClass="legend-swatch-muted"
            labels={labels}
            onLabelChange={onLabelChange}
            activeTool={activeTool}
            onToolSelect={onToolSelect}
          />
        )}
        {intervalText && (
          <LegendRow swatchClass="legend-swatch-interval" name="Interval">
            <span className="legend-fixed">{intervalText}</span>
          </LegendRow>
        )}
        {showToday && (
          <LegendRow swatchClass="legend-swatch-today" name="Today">
            <span className="legend-fixed">Today</span>
          </LegendRow>
        )}
      </ul>
    </section>
  );
}
