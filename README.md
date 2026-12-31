<div align="center">

<img src="assets/icon.png" alt="Kakadub" width="180">

# Kakadub

**Voice-over translation for YouTube that runs on your own computer.**

No cloud. No account. No Yandex.

[![License: GPL v3](https://img.shields.io/badge/license-GPL--3.0--or--later-ffc83d)](LICENSE)
![Chrome 116+](https://img.shields.io/badge/Chrome%20%2F%20Edge-116%2B-20242c)
![Firefox 140+](https://img.shields.io/badge/Firefox-140%2B-20242c)
![Voices in 44 languages](https://img.shields.io/badge/voices-44%20languages-20242c)

**English** · [Русский](README.ru.md)

[Features](#features) · [Install](#install) · [Usage](#usage) · [How it works](#how-it-works) · [Permissions](#permissions) · [Languages](#languages) · [FAQ](#faq) · [Development](#development)

</div>

> [!IMPORTANT]
> **Firefox:** the add-on has been submitted to addons.mozilla.org and is waiting for review.
> Until it is approved, it can only be installed [temporarily](#firefox), from the [release](https://github.com/digital-bombyx/Kakadub/releases) archive.

---

Open a video in a language you do not speak, press one button, and a voice reads the translation over
the quietened original. Kakadub takes the captions YouTube already has, translates them and speaks them
with small models that run inside your browser.

## Features

- **Private by design.** The text of the video is translated and spoken on your device. No server of ours exists.
- **Light.** The models are made for ordinary processors; no graphics card is needed. English to Russian takes about 95 MB, downloaded once.
- **Keeps up with the video.** Each phrase is fitted into its own time slot. Seeking, pausing and changing speed all work, and at 2x or 3x the voice speeds up without a chipmunk effect.
- **Lowers the original sound** while the voice speaks and brings it back in long pauses.
- **44 voice-over languages** and 160 voices to choose from.
- **Prefers human subtitles.** If the author has already translated the video into your language, that text is read as is.
- **Reads notation properly.** In Russian, `28x28`, `$5`, `60 км/ч` or `в 90-х` are spoken the way people say them.
- **Few permissions**, each one [explained below](#permissions).

### Compared with VOT

[Voice Over Translation](https://github.com/ilyhalight/voice-over-translation) is a great project and the
inspiration for this one; the look of our button comes from it. The two make different trade-offs:

| | Kakadub | VOT |
|---|---|---|
| Where translation happens | on your device | on Yandex servers |
| Sites | YouTube | dozens |
| Needs captions | yes, automatic ones are fine | no |
| First run | downloads the models | nothing to download |

Pick VOT if you need other sites or videos without captions. Pick Kakadub if you would rather not send
what you watch to a third party.

## Install

### Chrome, Edge and other Chromium browsers

1. Download `kakadub-*-chrome.zip` from [Releases](https://github.com/digital-bombyx/Kakadub/releases) and unpack it into a folder you will keep.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Press **Load unpacked** and choose that folder.

### Firefox

1. Download `kakadub-*-firefox.zip` from [Releases](https://github.com/digital-bombyx/Kakadub/releases). There is no need to unpack it.
2. Open `about:debugging#/runtime/this-firefox`.
3. Press **Load Temporary Add-on** and choose the archive.

The archive is not signed by Mozilla yet, so Firefox removes the add-on when it restarts.

## Usage

1. Open a video on YouTube and press the button at the top of the player.
2. On the first run, wait for the models to download. The video pauses by itself and continues when the first phrase is ready.
3. Press the button again to turn the voice-over off.

The **⋮** next to the button opens the settings:

| Setting | What it does |
|---|---|
| Translate to | language of the voice-over; your browser's language by default |
| Voice | the voice, with its licence and size shown below |
| Voice-over volume | loudness of the translation |
| Original volume | how much of the original remains under the voice, 15% by default |
| Always translate foreign videos | starts the voice-over without pressing the button |

The toolbar icon shows how much space the models take and can delete them.

## How it works

```mermaid
flowchart LR
  A[YouTube captions] --> B[Sentences]
  B --> C[Translation<br>Bergamot]
  C --> D[Notation and phonemes<br>eSpeak NG]
  D --> E[Speech<br>Piper on ONNX Runtime]
  E --> F[Fitted to the video]
```

1. **Captions.** YouTube serves captions only to requests signed by its own player. Kakadub lets the player make such a request and reuses its signature. No function of the page is replaced.
2. **Sentences.** Automatic captions come as loose words. They are joined into sentences using punctuation, pauses and length, and sounds such as `[Music]` are dropped.
3. **Translation.** [Bergamot](https://github.com/browsermt/bergamot-translator) runs Mozilla's translation models, the ones made for Firefox. Pairs without English go through English.
4. **Speech.** Numbers and symbols are written out, [eSpeak NG](https://github.com/espeak-ng/espeak-ng) turns the text into phonemes, and a [Piper](https://github.com/OHF-Voice/piper1-gpl) voice speaks them.
5. **Timing.** The voice model itself is asked to speak faster when a phrase is long. If that is not enough, the finished audio is sped up with its pitch preserved.

About a minute of speech is prepared ahead. On the development machine a sentence is translated in about
0.1 s and speech is produced about five times faster than real time on a single core. The models are
unloaded three minutes after the last video that uses them.

## Privacy

Kakadub has no analytics, no telemetry and no server. It makes only these requests:

| Address | What for | When |
|---|---|---|
| `www.youtube.com` | captions of the current video | when you turn the voice-over on |
| `storage.googleapis.com` (Chrome) | Mozilla's list of models and translation models | first use of a language, then a weekly list update |
| `firefox.settings.services.mozilla.com`, `firefox-settings-attachments.cdn.mozilla.net` (Firefox) | the same | the same |
| `huggingface.co` and its CDN | voices | first use of a voice |

Like any download, these reveal your IP address to the server and which language or voice you chose.
They never contain anything about the video.

## Permissions

| Permission | Browser | Why |
|---|---|---|
| Access to `www.youtube.com` | both | the button, the captions and the voice-over |
| `storage` | both | your settings |
| `unlimitedStorage` | both | downloaded models, which are larger than the usual quota |
| `offscreen` | Chrome | a hidden page that runs the models |
| Access to `storage.googleapis.com` | Chrome | downloading translation models; Mozilla's own CDN refuses Chromium browsers |

There is no access to other sites, tabs or browsing history.

## Languages

**Voice-over into 44 languages:** Afrikaans, Albanian, Arabic, Bangla, Basque, Bulgarian, Catalan, Czech,
Danish, Dutch, English, Estonian, Finnish, French, German, Greek, Gujarati, Hindi, Hungarian, Icelandic,
Indonesian, Italian, Kannada, Korean, Latvian, Malayalam, Marathi, Norwegian Bokmål, Persian, Polish,
Portuguese, Romanian, Russian, Serbian, Slovak, Slovenian, Spanish, Swedish, Tamil, Telugu, Turkish,
Ukrainian, Urdu, Vietnamese.

**Voice-over from** all of these and also from Belarusian, Chinese, Galician, Hebrew, Japanese, Lithuanian,
Malay, Tagalog, Thai and Uyghur. In Firefox also from Azerbaijani, Bosnian and Croatian; from Serbian for
now only in Firefox.

**Not yet into** Chinese, Japanese, Thai or Lithuanian: their voices need a separate way of processing text.

### Voice licences

The voices come from the [Piper catalogue](https://huggingface.co/rhasspy/piper-voices), and each has its own
licence, shown in the menu. Voices without any licence are not offered. Non-commercial and unclear ones are
marked and never picked by default if a freely licensed voice exists. For Indonesian, Korean, Serbian and
Turkish only non-commercial voices are available.

## Limitations

- The video must have captions. Automatic ones are fine, but their mistakes get translated too.
- Live streams are not supported.
- One voice reads all speakers.
- Sentences are translated one by one, so rare terms and jokes may come out literally.
- If the speaker is very fast and the video is sped up as well, the voice may fall slightly behind; a phrase that is far too late is skipped.

## FAQ

**The button says "YouTube did not provide captions".**
Reload the page and try again. If captions do not appear in YouTube's own player either, there is nothing to translate.

**"Model download failed".**
Check that your network, firewall or blocker allows the [addresses above](#privacy). Downloaded files are kept, so only the missing ones are fetched again.

**A word is mispronounced.**
Please [open an issue](https://github.com/digital-bombyx/Kakadub/issues) with the phrase, language and voice. Such mistakes can often be fixed for a whole group of words at once.

**Does it work without the internet?**
Once the models are downloaded, translation and speech need no network. YouTube itself still does.

**Will you support other sites?**
We focus on YouTube, but pull requests are welcome, see below.

## Development

Requires Node.js 22 or newer and npm. The result does not depend on the operating system.

```sh
npm ci
npm run build            # Chrome: .output/chrome-mv3
npm run build:firefox    # Firefox: .output/firefox-mv2
npm test                 # unit tests
npm run compile          # type check
```

`npm run dev` starts a browser with live reload; `npm run zip` and `npm run zip:firefox` make store packages.
Built with [WXT](https://wxt.dev) and TypeScript, without a UI framework.

| Path | Contents |
|---|---|
| `entrypoints/captions.content.ts` | captions, runs in the page |
| `entrypoints/youtube.content.ts` | page integration, ties everything together |
| `entrypoints/engine/` | hidden page that owns the models |
| `src/engine/` | translation, phonemes, speech, model storage |
| `src/dub/` | synchronisation with the video, speeding speech up |
| `src/segments.ts` | captions to sentences |
| `src/ui/` | button and menu |
| `scripts/voices.mjs` | regenerates the voice catalogue |

### Good places to start

- **Interface language:** copy `en` in `src/i18n.ts`, translate it and add it to `locales`.
- **Reading numbers and symbols:** add a function for your language to `rules` in `src/engine/spell.ts`.
- **Another site:** provide captions as `entrypoints/captions.content.ts` does and a page script like `entrypoints/youtube.content.ts`. The engine and synchronisation know nothing about YouTube.

Please run `npm test` and `npm run compile` before opening a pull request.

## Credits

[voice-over-translation](https://github.com/ilyhalight/voice-over-translation) for the idea and the look ·
[Mozilla Translations](https://github.com/mozilla/translations) and [Bergamot](https://github.com/browsermt/bergamot-translator) ·
[Piper](https://github.com/OHF-Voice/piper1-gpl) and the authors of its voices ·
[eSpeak NG](https://github.com/espeak-ng/espeak-ng) ·
[ONNX Runtime](https://github.com/microsoft/onnxruntime)

## License

[GPL-3.0-or-later](LICENSE). Licences of third-party parts are in [THIRD_PARTY.md](THIRD_PARTY.md).

Kakadub is not affiliated with YouTube, Google, Mozilla or Yandex.
