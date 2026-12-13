import Version from "./Version";

const AGENT_GUIDE_URL = `${process.env.PUBLIC_URL}/llms.txt`;

export default function About(props) {
  return (
    <section
      className="about"
      id="cal-about"
      aria-labelledby="cal-about-heading"
    >
      <div className="panel-header">
        <h3 id="cal-about-heading">Why this exists</h3>
        <button type="button" className="link-button" onClick={props.onHide}>
          Hide
        </button>
      </div>
      <p>
        Most calendar apps show one month at a time and hide everything inside
        events. This planner lays out several months side by side so you can see
        the shape of a period at a glance: a trip, a roster, school terms, days
        you're away, or something that repeats every 8 weeks.
      </p>
      <p>
        Colour the dates that matter, mute the ones that don't, and add short
        notes. Everything stays in your browser. There's no account and nothing
        is sent anywhere.
      </p>
      <p>
        <strong>Share or generate a calendar with a link.</strong> "Copy link"
        puts the whole calendar in a URL. An AI agent can build the same kind of
        link from a plain description, e.g. "my trip is 10 to 20 January, flight
        on the 12th". Point it at the{" "}
        <a href={AGENT_GUIDE_URL}>link format guide</a>.
      </p>
      <Version />
    </section>
  );
}
