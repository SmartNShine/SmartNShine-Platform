/** ISO date to the value a datetime-local input wants, in the viewer's own time zone. */
export const toLocalInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

/** The value of a datetime-local input to an ISO date, or null when it's empty. */
export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null);
