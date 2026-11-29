export const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// 将 UTC 时间字符串转换为时间戳（毫秒）
export const utcToTimestamp = (utcDate: Date): number => {
  return new Date(utcDate.toISOString()).getTime();
};

// 将时间戳（毫秒）转换为 UTC 时间字符串
export const timestampToUtc = (timestamp: number): string => {
  return new Date(timestamp).toISOString();
};
