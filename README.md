# Tavern Jukebox

A jukebox the whole of gno.land shares. Anyone can write a two-bar loop and press it into a record. Anyone can drop a coin to play it, with a dedication if they like, and everyone in the room hears it at the same bar, at the same moment. The coin goes to the person who wrote it, and if the song is a remix, part of it travels up to the songs it came from.

No admin, no house cut, no backend. The songs, the queue and every coin live in one realm.

| | |
| --- | --- |
| **Try it** | [tavern-jukebox.vercel.app](https://tavern-jukebox.vercel.app) on gno.land mainnet · [the testnet room](https://tavern-jukebox.vercel.app/?net=onyx), where the film was shot |
| **Watch it** | [The 2-minute demo film](https://youtu.be/Zp4B-pDF7ew) |
| **Use it from gnoweb** | [mainnet](https://gno.land/r/g1ydmspz5zf5pntusfym3zkdlfw3jz2zhelapxat/jukebox) · [Onyx testnet](https://onyx.testnets.gno.land/r/nym-jukebox777/jukebox/v2) |
| **Mainnet** | realm `gno.land/r/g1ydmspz5zf5pntusfym3zkdlfw3jz2zhelapxat/jukebox` · package `gno.land/p/g1ydmspz5zf5pntusfym3zkdlfw3jz2zhelapxat/tune` |
| **Onyx testnet** | realm `gno.land/r/nym-jukebox777/jukebox/v2` · package `gno.land/p/nym-jukebox777/tune` |
| **Tests** | 25 Gno tests, lint clean: `cd gno && gno test ./p/tune ./r/jukebox` |

![The room: the record on the platter, the queue stacked on the post, the arm on the groove](docs/img/room.jpg)

## What it's for

Music made on a chain usually stops at "mint a file". Tavern Jukebox treats a song as text that the chain understands. It can be parsed, drawn, remixed and paid. That gives four things that are hard to get elsewhere:

- **A coin goes straight to the person who wrote the song.** No label, no platform cut, no payout threshold. Royalties wait in the realm until the composer claims them.
- **Remixes pay their roots.** A remix names its parent on chain. Every coin it earns sends 20% one step up, and that song passes 20% of its share up again. A loop that inspires a family of remixes keeps earning from all of them.
- **A shared room.** The queue is a schedule in block time, not a playlist on someone's server. Every browser plays the same bar at the same moment, so paying for a song means playing it *for everyone there*, like a real jukebox in a real bar.
- **Songs as messages.** A coin can carry a dedication ("for Ada, happy birthday"). The whole room reads it while the song plays, and it stays on the bar's tab with the patron's name. Playing someone a song becomes a way to say something to them, in public, for a coin that goes to whoever wrote it.

It's built for the tavern: a place to hang out, pass a song around, and tip the person who made the room better.

## Using it

1. **Listen.** Press play on the room. When nobody has paid for a song, the house band's records rotate for free, so the room is never silent.
2. **Pick records.** Every song is a title strip in *Selections*. Hear it on your own first, then drop a coin (1 GNOT) to play it for the room. Write who it's for, if you like: the dedication shows under the record while it plays.
3. **Pay for several at once.** Press **+** on as many records as you like, put them in order, and queue the whole stack with one signature. gno.land transactions carry several calls and run all or none, so a full queue never takes half your coins.
4. **Write one.** The *Studio* is a lamp grid. Click to light a drum hit, drag to paint, place melody notes and drag to hold them. You hear edits on the next beat. Press it into a record when it's right.
5. **Remix one.** Open any song and press *Remix it*. You start from its exact loop, and an A/B switch flips between theirs and yours on the beat.
6. **Get paid.** Your composer page shows what you've earned and what's waiting. *Claim* sends it to your wallet.
7. **See who's here.** *At the bar* is the room's tab: every play, tip, new record and claim, with what people wrote on their coins, and the regulars on their coasters. Listeners aren't on chain, so the bar only counts people who paid.

Every action works from [gnoweb](https://gno.land/r/g1ydmspz5zf5pntusfym3zkdlfw3jz2zhelapxat/jukebox) too. The realm's own pages show the room, the bar's tab and each song's score (drawn as SVG), and every action has a link that opens the call ready to sign.

| Studio | A song, its sleeve and its family |
| --- | --- |
| ![The studio: drum lamps and melody lanes](docs/img/studio.jpg) | ![A remix's page in day mode, with sleeve art drawn from its own notes](docs/img/song.jpg) |

| The lamp wall, lit in time with the room | The same song on gnoweb |
| --- | --- |
| ![Lamp wall](docs/img/lamp-wall.jpg) | ![gnoweb renders the realm: score, actions, family tree](docs/img/gnoweb-song.jpg) |

| At the bar: the room's tab and its regulars | The whole room on gnoweb |
| --- | --- |
| ![At the bar: plays with their dedications, a remix, a claim, and the regulars' coasters](docs/img/bar.jpg) | ![gnoweb renders the room: now playing, the bar's tab with dedications, the charts](docs/img/gnoweb-room.jpg) |

## How it works

```mermaid
flowchart LR
  room["Each listener's browser<br/>React · three.js · a Web Audio band"]
  rpc[("gno.land RPC")]
  gnoweb["gnoweb"]
  realm["r/jukebox<br/>songs · schedule · royalties · the bar's tab"]
  tune["p/tune<br/>format · canonical text · SVG · JSON"]
  libs["p/nt/avl · p/moul/txlink · r/sys/users"]
  room -- "reads: vm/qeval NowJSON(), SongJSON(id) …" --> rpc
  room -- "writes: Adena, one or more m_call per transaction" --> rpc
  gnoweb -- "vm/qrender: Render(path)" --> rpc
  rpc --> realm
  realm -- import --> tune
  realm -- import --> libs
```

### A song is a line of text

```
bpm=96;key=A;scale=minor;
kick=x.....x...x.....x.....x...x.....;
snare=....x.......x.......x.......x...;
hat=x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.;
bass=1-----1-4---5---1-----1-4---5---;
lead=5-3-1---3-5-6-5-8-6-5-3-2---1---
```

Two bars, 32 sixteenth-note steps, five parts. Drums are `.` (rest), `x` (hit) and `X` (accent). Melody steps are scale degrees `1`–`9`, with `-` holding the note before it. Tempo runs from 60 to 180 bpm, in any key, in major, minor, dorian or either pentatonic scale.

The package [`gno.land/p/nym-jukebox777/tune`](gno/p/tune) parses this, rejects anything malformed, and writes it back in one canonical form. That makes "the same song" a byte-for-byte check. The realm refuses an exact copy of a song that's already there and points to a remix instead (`this exact tune is already on the jukebox; remix it instead`), which pays the song's writer. A remix has to change something. The same package renders the SVG score that gnoweb shows, and the JSON the web app reads. Any other realm can import it.

### The room keeps time on chain

`Queue` writes the song into a schedule: a start and an end in milliseconds of block time. A song starts 3 seconds after the coin lands, or 4 seconds after the song before it ends, so the arm has time to change records. Each song plays its loop eight times.

Every browser reads that schedule and plays it with a Web Audio synth against its own clock. Notes are booked 150 ms ahead on the audio clock and topped up every 25 ms. Wall time is mapped to audio time with the sound card's output timestamp. Nothing is streamed: there's no audio file anywhere.

The synth plays it like a small bar band: an electric piano (two sine waves, one bending the other, struck bright and settling round, with a tine's ping and a suitcase tremolo), a plucked upright bass, a felt-beater kick, brushes on the snare, and a little tape saturation in a short wooden room.

The house rotation fills the quiet between paid plays. It's worked out from the clock alone, so everyone gets the same one, and it stops early to make way when someone pays.

### Where a coin goes

```
1 GNOT on a remix of a remix
  0.80 → whoever made the remix you played
  0.16 → the remix it came from
  0.04 → the original
```

Each step keeps 80% and passes 20% up, for at most eight steps. Whatever reaches the last step stays there, so no coin is lost. Tips (0.01 GNOT and up) split the same way. Credits pile up per address, and `Claim` pays them out (pull, not push). You can't tip your own song, and plays you buy for yourself don't count toward the charts.

### The realm

| Write | |
| --- | --- |
| `Publish(title, text) int` | Press a new record. Returns its number. |
| `Remix(parent, title, text) int` | Press a record that names its parent. It has to differ from it. |
| `Queue(id, note)` | Send exactly 1 GNOT. Puts the song on the schedule. `note` is an optional dedication. |
| `Tip(id, note)` | Send 0.01 GNOT or more, with an optional note. Split up the family like a coin. |
| `Claim() int64` | Send yourself everything you're owed. |

| Read (JSON) | |
| --- | --- |
| `NowJSON()` | What's playing, what's queued, what just played, and the newest lines of the bar's tab. |
| `SongJSON(id)` | One song with its tune, its ancestors and its remixes. |
| `SongsJSON(order, offset, limit)` | Songs by `new`, `top` or `tips`, up to 50 at a time. |
| `ComposerJSON(addr)` | A composer's records, lifetime earnings and claimable balance. |
| `FeedJSON(limit)` | The bar's tab, newest first: plays, tips, new records and claims, with their notes. |
| `PatronsJSON(limit)` | The regulars: who has put the most in, how many songs and tips. |
| `StatsJSON()` | Totals for the whole jukebox. |

Guards: payments must come straight from a wallet (`IsUserCall`) and only in ugnot. Titles are 1–48 bytes of printable text, dedications up to 80, with no bidi overrides or zero-width characters to disguise them. gnoweb escapes every user string, tables included. The queue holds 20 upcoming songs, and a remix tree can go 64 deep. Errors are written for people (`jukebox: the queue is full, try again after the next song`), and the web app shows them as they are.

## Why Gno

A jukebox is a public thing: everyone sees the same queue, and everyone should be able to check where their coin goes. These parts of Gno carry the design:

- **State is plain Go.** The songs, the remix tree, the credits and the regulars are `avl` trees, and the queue is a slice, all declared at package level in [`jukebox.gno`](gno/r/jukebox/jukebox.gno). Gno saves them between transactions by itself. There's no storage layout, ABI or encoding code to keep in step.
- **The chain is the API.** The web app reads by sending a Go expression to a public node with `vm/qeval`, such as `gno.land/r/nym-jukebox777/jukebox/v2.NowJSON()`. No indexer, no subgraph, no database of ours. Writes go through [Adena](https://www.adena.app).
- **The code you read is the code that runs.** A realm is stored on chain as source. gnoweb's *Source* tab shows exactly the code that decides where a coin goes, with no bytecode and no separate verification step.
- **gnoweb is a second front end.** `Render` in [`render.gno`](gno/r/jukebox/render.gno) writes the realm's own pages: every score as SVG, the queue with dedications, the bar's tab, the regulars and each family tree, with ready-to-sign Queue, Tip and Claim links. If the website went down, you could still queue, tip and claim from gnoweb.
- **Packages compose by import.** `p/tune` holds no state, so any realm can import it to check, compare or draw a song. The gnoweb buttons come from `gno.land/p/moul/txlink/v0`, a package someone else published. Composer names come from gno.land's own user registry, `gno.land/r/sys/users`, so there's no profile system here at all.
- **Time is block time.** `time.Now()` inside a realm returns the block's time, so the schedule `Queue` writes is the same on every node and for every listener.
- **Coins come with the call.** GNOT rides along with the call itself, with no token contract and no approvals. `Queue` checks `cur.Previous().IsUserCall()`, so the coins came straight from a wallet, then reads them with `unsafe.OriginSend()`. Royalties leave only through `Claim`, which pays from the realm's own banker (`banker.BankerTypeRealmSend`).
- **Several calls, one transaction.** A transaction can carry several `m_call` messages and runs them all or none. That's how a stack of records takes one signature: block 1,771,096 holds five `Queue` calls in a single transaction.
- **Events.** `Published`, `Queued`, `Tipped` and `Claimed` go out with `chain.Emit`, so a bot or a chart can follow the room from the transaction log.

## On chain now

Every action in the demo film is a real transaction on the Onyx testnet. A few to check:

| | Block |
| --- | --- |
| Realm v2 deployed | 1,712,944 |
| A play dedicated "happy birthday, Ada" | 1,770,814 |
| Five records queued in one transaction, each "a round for the whole bar" | 1,771,096 |
| A remix pressed: *Cellar Door (Lantern Light)* | 1,771,163 |
| A composer claims 1.6 GNOT in royalties | 1,771,190 |

By Dec 14 2026 the jukebox held 9 records (3 of them remixes, one a remix of a remix), 12 paid plays and a tip, 12.25 GNOT paid in and 2.6 GNOT claimed by composers. All of it comes from our own wallets so far: the deployer, a patron and a second composer. To check the totals yourself:

```sh
gnokey query vm/qeval --data 'gno.land/r/nym-jukebox777/jukebox/v2.StatsJSON()' \
  -remote https://rpc.onyx.testnets.gno.land:443
```

## Known limits

- **Clocks.** Everyone hears the same bar as long as their device's clock is right. Phones and computers set their clocks over the network, usually to within a fraction of a second; a device whose clock is far off hears the room early or late.
- **The house rotation lives in the web app.** The free house records between paid plays are worked out in the browser. The realm only knows paid plays, so gnoweb's *Now playing* is quiet between them.
- **The public RPC.** Public nodes rate-limit and sometimes lag, Onyx's especially. The app gives each read 12 seconds and three tries, ignores answers older than the last block it saw, and backs off for up to a minute after failures. If the chain can't be reached, it says so and plays the demo room.
- **Listeners aren't on chain.** Only people who pay show up at the bar.

## What's in the repo

```
gno/p/tune        the record format: parse, canonical text, SVG score, JSON
gno/r/jukebox     the realm: songs, schedule, royalties, claims, gnoweb pages, JSON API
web/              the room: React, a Web Audio synth, a three.js record changer, Adena
scripts/          deploy, call, seed and mainnet helpers (NET=local, onyx or mainnet)
```

The web app reads the chain with `vm/qeval` over the public RPC and writes through [Adena](https://www.adena.app). Without Adena, every action falls back to the same call on gnoweb. Fees follow the chain's going gas price, so a single call costs about 0.03 GNOT. Gno also takes a storage deposit for the bytes a call writes; a play writes about 0.15 GNOT's worth. The sheets show both before you sign.

## Run it yourself

**Tests** (25, all passing). You need the [gno toolchain](https://github.com/gnolang/gno):

```sh
cd gno
gno test ./p/tune ./r/jukebox
```

**A local chain with gnoweb:**

```sh
cd gno
gnodev local -paths gno.land/r/nym-jukebox777/jukebox/v2,gno.land/p/nym-jukebox777/tune
```

**The web app:**

```sh
cd web
pnpm install
pnpm dev                 # http://localhost:5173, reads gno.land mainnet
# add ?net=onyx for the testnet, ?net=local for the gnodev chain, or ?net=demo for an offline room
```

**The mainnet copy:**

```sh
scripts/mainnet.sh       # writes .dev/mainnet with mainnet paths, then tests and lints it
```

## Deployed

### gno.land mainnet

| | |
| --- | --- |
| Chain | gno.land mainnet (`gnoland-1`) |
| Realm | [`gno.land/r/g1ydmspz5zf5pntusfym3zkdlfw3jz2zhelapxat/jukebox`](https://gno.land/r/g1ydmspz5zf5pntusfym3zkdlfw3jz2zhelapxat/jukebox) (height 2347284) |
| Package | `gno.land/p/g1ydmspz5zf5pntusfym3zkdlfw3jz2zhelapxat/tune` (height 2347279) |
| Web | https://tavern-jukebox.vercel.app |

Mainnet puts packages under the deployer's address, and the deployer is the same key as on Onyx. It's the same code with only the paths changed: [`scripts/mainnet.sh`](scripts/mainnet.sh) writes that copy, fails if any testnet path is left, and runs the tests and `gno lint` with the mainnet toolchain. The seven house records were pressed on mainnet in the same order as on Onyx, so their numbers match.

### Onyx testnet

| | |
| --- | --- |
| Chain | Onyx testnet (`onyx-1`) |
| Realm | [`gno.land/r/nym-jukebox777/jukebox/v2`](https://onyx.testnets.gno.land/r/nym-jukebox777/jukebox/v2) (height 1712944) |
| Package | `gno.land/p/nym-jukebox777/tune` (height 1710774) |
| Web | https://tavern-jukebox.vercel.app/?net=onyx |

Gno packages can't be changed once deployed, so dedications and the bar's tab went out as a new version of the realm. The first version, without them, is still at `gno.land/r/nym-jukebox777/jukebox` (height 1710777). The house records were pressed again on v2 in the same order, so their numbers match.

Built for the [Gnome Tavern hackathon](https://dorahacks.io/hackathon/gnome-tavern/detail) on DoraHacks.

## License

MIT
