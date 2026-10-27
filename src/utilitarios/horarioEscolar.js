export const fusoHorarioEscolar = "America/Sao_Paulo";

const formatadorHorarioEscolar = new Intl.DateTimeFormat("en-GB", {
  timeZone: fusoHorarioEscolar,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function partesHorarioEscolar(data) {
  return Object.fromEntries(
    formatadorHorarioEscolar.formatToParts(data)
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, Number(value)]),
  );
}

export function criarDataHorarioEscolar({ year, month, day, hour, minute }) {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute);
  const represented = partesHorarioEscolar(new Date(utcGuess));
  const representedUtc = Date.UTC(
    represented.year,
    represented.month - 1,
    represented.day,
    represented.hour,
    represented.minute,
    represented.second,
  );
  return new Date(utcGuess - (representedUtc - utcGuess));
}
