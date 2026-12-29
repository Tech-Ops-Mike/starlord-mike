# Adventures of Starlord Mike

An original first-person space combat game. It is plain static files: no server code, database or build step.

## Host it
Upload every file in this folder to one directory on your web server, for example `/games/space-fighter-mike/`, then open that address. Any static host works (nginx, Caddy, Apache, GitHub Pages).

If your site sends a Content-Security-Policy header, it needs to allow inline styles.

To embed it in another page:

    <iframe src="/games/space-fighter-mike/" width="100%" height="720" allow="fullscreen; gamepad; autoplay" style="border:0"></iframe>

## Make it load fast (nginx)

    location /games/space-fighter-mike/ {
        gzip on;
        gzip_types application/javascript text/css;
        location ~* \.(mp3|woff2)$ { expires 30d; }
    }

Music is fetched only for the universe being played, about 1.2 to 1.8 MB each.

## Files
- `music0a.mp3` to `music5b.mp3`: original music, a calm (a) and a battle (b) layer per universe; `music6a.mp3` is the boss theme, `music7a.mp3` the menu theme
- `index.html`: page, menus and styles
- `world.js`: sky, ships, asteroids, cockpit, textures
- `game.js`: flight, weapons, enemies, missions, HUD, sound, controls
- `three.bundle.js`: Three.js r188 (MIT, see `THREE-LICENSE.txt`)
- `*.woff2`: Sofia Sans Condensed (SIL Open Font License)

## Easy things to change in game.js
- Missions, waves and radio lines: `MIS`
- Enemy speed as a share of yours: `ENEMY_SPEED`
- Enemy health, turning, weapons and movement: `KIND`
- Player ships and their stats: `SHIPS` in world.js
- Player flight feel: `player()`

## Changelog
- v29: optimized for browsers. Planets, rings and canopy glass are painted once, asteroids behind you are skipped, edge smoothing covers only the 3D scene, smaller 3D library, readable code
- v32: six new worlds (lands.js): Skull Shoals, Skybreak Sea, Shattered Forge, Crystal Cathedral, Worldtree Garden, Stormglass City
- v23 to v28: six universes, seven ships, four extra game modes, new music, special moves on cooldown
- v10 to v22: bosses, pickups, tutorial, aim help, third-person view
- v1 to v9: first playable version
