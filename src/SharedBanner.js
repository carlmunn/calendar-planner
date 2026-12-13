// Shown while a calendar from a link is open. Changes aren't saved until
// "Keep this", which replaces the user's saved calendar.
//
export default function SharedBanner(props) {
  const { problems, onKeep, onDiscard } = props;

  return (
    <section
      className="shared-banner"
      role="region"
      aria-label="Shared calendar"
    >
      <p>
        You're viewing a calendar from a link. Your own saved calendar is
        untouched. Changes here aren't saved unless you keep this one, which
        replaces yours.
      </p>
      {problems.length > 0 && (
        <details className="shared-problems">
          <summary>
            {problems.length === 1
              ? "1 part of the link couldn't be read"
              : `${problems.length} parts of the link couldn't be read`}
          </summary>
          <ul>
            {problems.map((problem, index) => (
              <li key={index}>{problem}</li>
            ))}
          </ul>
        </details>
      )}
      <div className="shared-actions">
        <button type="button" className="note-button note-add" onClick={onKeep}>
          Keep this
        </button>
        <button type="button" className="note-button" onClick={onDiscard}>
          Back to mine
        </button>
      </div>
    </section>
  );
}
