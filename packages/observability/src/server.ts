type Fields = Record<string, string | number | boolean | undefined>;
type Level = "info" | "error";
export type LogRecord = Fields & { event: string; level: Level };
function createLogger(write: (level: Level, record: Fields & { event: string }) => void) {
  return {
    info(event: string, fields: Fields = {}) {
      write("info", { ...fields, event });
    },
    error(event: string, fields: Fields = {}) {
      write("error", { ...fields, event });
    },
  };
}
export const logger = createLogger((level, record) => console[level](JSON.stringify(record)));
export function createMemoryLogger() {
  const records: LogRecord[] = [];
  return {
    records,
    ...createLogger((level, record) => {
      records.push({ ...record, level });
    }),
  };
}
