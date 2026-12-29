/** Level of a battery in percent, in the same steps as a link: good, weak or poor. */
export function batteryLevel(percent: number): 'good' | 'weak' | 'poor' {
  if (percent > 50) return 'good';
  return percent > 20 ? 'weak' : 'poor';
}
