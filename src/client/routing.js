// Pure helpers that turn URLs into { room, name } routes and back.
// Two URL styles are supported:
//   http://<host>:<port>/<room>/<player_name>
//   http://<host>:<port>/#<room>[<player_name>]

export const ROOM_PATTERN = /^[a-zA-Z0-9_-]{1,32}$/;

const safeDecode = value => {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
};

const toRoute = (room, name) => {
  const decodedRoom = room === null ? null : safeDecode(room);
  const decodedName = name === null ? null : safeDecode(name);
  const cleanName = decodedName?.trim();
  return decodedRoom && cleanName ? { room: decodedRoom, name: cleanName } : null;
};

export const roomFromPath = pathname => {
  const segments = pathname.split('/').filter(Boolean);
  return segments.length === 2 ? toRoute(segments[0], segments[1]) : null;
};

export const roomFromHash = hash => {
  const match = /^#?([^[\]]+)\[([^[\]]+)\]$/.exec(hash || '');
  return match ? toRoute(match[1], match[2]) : null;
};

export const routeToPath = ({ room, name }) =>
  `/${encodeURIComponent(room)}/${encodeURIComponent(name)}`;

export const isValidRoute = route =>
  Boolean(route && ROOM_PATTERN.test(route.room) && route.name && route.name.length <= 18);
