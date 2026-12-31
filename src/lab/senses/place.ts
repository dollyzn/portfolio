import { needSafety, SenseError, type Opening } from "./sense";

export type Place = { lat: number; lon: number };

export async function askPlace({ signal }: Pick<Opening, "signal">): Promise<Place> {
  needSafety();
  if (!("geolocation" in navigator)) throw new SenseError("missing");
  const place = await new Promise<Place>((done, fail) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => done({ lat: coords.latitude, lon: coords.longitude }),
      ({ code }) => fail(new SenseError(code === 1 ? "denied" : code === 2 ? "missing" : "failed")),
      { maximumAge: 600_000, timeout: 12_000 },
    ),
  );
  signal.throwIfAborted();
  return place;
}
