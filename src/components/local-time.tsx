"use client";

import { useEffect, useState } from "react";
import { formatWhen } from "@/lib/format";

// Filled in the browser only: the server does not know the viewer's time zone.
export function LocalTime({ date }: { date: Date }) {
  const [text, setText] = useState("");
  useEffect(() => setText(formatWhen(date, new Date())), [date]);
  return <time dateTime={date.toISOString()}>{text}</time>;
}
