// An error whose message is safe and useful to show to the seller as it is.
export const shown = (message) => Object.assign(new Error(message), { expose: true });
