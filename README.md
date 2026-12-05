# BUSY Bar Apps

Twelve small apps for the BUSY Bar. Each app can be built on its own.

![Five BUSY Bar apps. Brew timer, rubber duck prompt, rocket countdown, decision reel and daily card.](preview/first-sunday.png)

![Four BUSY Bar apps. Kettlebell session, focus timer, gym clock and breathing pacer.](preview/second-sunday.png)

![Three BUSY Bar apps. Hokusai print tour, beehive garden and kelp forest.](preview/third-sunday.png)

| App | What it does |
| --- | --- |
| [Pour Over](pourover/README.md) | A V60 and Kalita Wave brew timer with animated pour guides |
| [Rubber Duck](duck/README.md) | Questions for when you and your coding agents get stuck |
| [Ship It!](shipit/README.md) | A miniature rocket launch to celebrate finished work |
| [Decision Wheel](wheel/README.md) | A spinning reel for small choices and games with friends |
| [Oracle](oracle/README.md) | One card a day for a change of perspective |
| [Kettlebell](kettlebell/README.md) | Guided one-bell sessions that fit the minutes of a desk break |
| [Bellodoro](bellodoro/README.md) | A focus timer whose breaks are guided kettlebell sessions |
| [Iron Fist](iron/README.md) | A gym clock for sets, rests and intervals that you can read from across the room |
| [Breathe](breathe/README.md) | A visual breathing pacer, from box breathing to guided rounds |
| [Fuji 36 Views](fuji/README.md) | Hokusai's Mount Fuji prints with slow camera tours and original koto music |
| [Apiary](bees/README.md) | A seasonal garden with a working beehive |
| [Kelp Forest Lofi](kelp/README.md) | A kelp forest window with lo-fi music made from marine sounds |

Kettlebell, Bellodoro, Iron Fist and Breathe each end their README with a safety note. Read it before you start.

## Build an app

With Node.js 24, run these commands in the app's folder.

```sh
npm ci
npm run typecheck
npm run build
```

The build writes an installable package to the app's `dist/` directory.

## License

The apps' original work is licensed under [GPL-3.0-only](LICENSE). See [NOTICE.md](NOTICE.md) for credits.
