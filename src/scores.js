// Sending a player's score to the game's leaderboard. The server keeps each
// reader's best, so this only has to report when the number goes up. Signed-out
// players are turned away there, quietly.
var seen = {}, count = {}, pending = {}, timers = {};

function send(game) {
  var score = pending[game];
  delete timers[game];
  fetch("/api/user-data?anon=gamescore", {
    method: "POST", credentials: "same-origin", keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ game: game, score: score }),
  }).catch(function () {});
}

export function resetVisit(game) { seen[game] = 0; count[game] = 0; }

// A score that stands on its own: points, a streak, a chain.
export function best(game, score) {
  if (!(score > (seen[game] || 0))) return;
  seen[game] = score;
  pending[game] = score;
  if (!timers[game]) timers[game] = setTimeout(function () { send(game); }, 1200);
}

// One more win this visit (words solved, hands taken).
export function win(game) {
  count[game] = (count[game] || 0) + 1;
  best(game, count[game]);
}

// One more opening of a game, for the counts on the profile page.
export function played(game) {
  fetch("/api/user-data?anon=gameplays", {
    method: "POST", credentials: "same-origin", keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ game: game }),
  }).catch(function () {});
}
