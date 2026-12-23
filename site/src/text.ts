const escape = (text: string) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Text as HTML, with `code` between backticks. */
export const withCode = (text: string): string => escape(text).replace(/`([^`]+)`/g, '<code>$1</code>');
