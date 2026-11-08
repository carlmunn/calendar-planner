import React from "react";
import { format, endOfMonth, eachDayOfInterval } from "date-fns";

export default function RowItem(props) {
  //const name = props.name;

  const dateStart = new Date();
  const oneMonthAgo = new Date(dateStart);
  oneMonthAgo.setMonth(dateStart.getMonth() - 1);

  const dateEnd = endOfMonth(dateStart);

  const days = eachDayOfInterval({ start: oneMonthAgo, end: dateEnd }).map(
    (day) => {
      return <li>{format(day, "dd/MM/yy")}</li>;
    },
  );

  return days;
}
