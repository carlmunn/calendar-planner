// A one-line notice in the top bar while a calendar from a link is open.
// Changes aren't saved until "Keep this", which replaces the user's saved
// calendar; the full explanation is in the tooltip so the notice stays out
// of the way of someone who only came to read the calendar.
//
const EXPLANATION =
  "This calendar came from a link. Your own saved calendar is untouched, " +
  "and changes here aren't saved unless you keep this one, which replaces yours.";

export default function SharedBanner(props) {
  const { problems, onKeep, onDiscard } = props;
  const skipped = problems.length;

  return (
    <div className="shared-notice" role="region" aria-label="Shared calendar">
      <span className="shared-notice-text" title={EXPLANATION}>
        Shared calendar
      </span>
      {skipped > 0 && (
        <span
          className="shared-notice-problems"
          title={problems.join("\n")}
          aria-label={`Parts of the link that couldn't be read: ${problems.join("; ")}`}
        >
          ({skipped} skipped)
        </span>
      )}
      <button
        type="button"
        className="bar-button bar-button-strong"
        title="Save this calendar in place of yours"
        onClick={onKeep}
      >
        Keep this
      </button>
      <button
        type="button"
        className="bar-button"
        title="Close this calendar and open your own"
        onClick={onDiscard}
      >
        Back to mine
      </button>
    </div>
  );
}
