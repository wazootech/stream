# First stream: Tuesday, January 5, 2027

Live at 6:30 PM PT, then Discord voice chat at 7:30. Finishing the task is a bonus: the
point is to work on something real and talk to people.

Load the plan, in the terminal or from the dashboard's **Session state** section. It
starts a five-minute "Starting soon" countdown.

```sh
npm run session -- load sessions/2027-01-05-first-stream.json
```

## Agenda

| Time | What                                                                                   |
| ---- | -------------------------------------------------------------------------------------- |
| 6:30 | Say hi, what Wazoo is, and tonight's goal.                                             |
| 6:35 | Show Computer answering in Discord. Let chat try it.                                   |
| 6:45 | Main task: [answer replies without a mention][task]. Read, write a test, make it pass. |
| 7:20 | Try it with chat, finished or not.                                                     |
| 7:25 | Recap, say what's next if you know, and move to voice chat.                            |

[task]: https://github.com/wazootech/computer/issues/18

## If it gets boring

Switch whenever you like. Say why, and move on.

- **Weird bug:** a query breaks if you
  [name a variable `constructor`](https://github.com/wazootech/sparql-engine/issues/426).
  It is easy to show in the [playground](https://sparql-engine.wazoo.dev/playground).
- **Build a bot with chat:** viewers invent one, and you write its
  [Botfile](https://botfile.wazoo.dev) live.
- **Talk to the voice agent:** ask it who works on what at Wazoo. Test it the day
  before.
- **Chat's pick:** open an issue or pull request that someone suggests.

If you run out of things to say, open [`when-stuck.md`](../docs/when-stuck.md).

## Rehearse

1. Do the [public test stream](https://github.com/wazootech/stream/issues/58) before
   January 5. Live chat and alerts have not been tested yet.
2. Load the plan above and talk through the first ten minutes. No need to go live.
3. Clear it with `npm run session -- reset`.

## Before going live

- [ ] Follow the [go-live checklist](../docs/go-live-checklist.md).
- [ ] Open the Computer repository, its issue #18, and Discord.
- [ ] Check that Computer answers in Discord.
- [ ] Close anything with keys or `.env` files in it.
