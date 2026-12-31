<div align="center">
<h1><img src="assets/icon.png" alt="Kakadub" width="160"></h1>

Private voice-over translation for YouTube. No cloud, no account: translation and speech run in your browser.

🇬🇧 [English](#english) · 🇷🇺 [Русский](#русский)
</div>

## English

Open a video, press the button at the top of the player, and a synthetic voice reads the translation
over the quietened original.

- **Private.** Video text never leaves your computer. Only the models are downloaded, once.
- **Light.** Small CPU models: about 30 MB per translation direction plus about 63 MB per voice.
- **Many languages.** Mozilla's translation models and Piper voices. Pairs without English go through English.
- **Few permissions.**

| Permission | Why |
|---|---|
| `www.youtube.com` | the button, captions and the voice-over |
| `storage`, `unlimitedStorage` | settings and downloaded models |
| `offscreen` (Chrome only) | a hidden page that runs the models |
| `storage.googleapis.com` (Chrome only) | downloading Mozilla's translation models |

### Limits

- Tested in Edge and Chrome-compatible browsers. The Firefox build passes Mozilla's linter but is still waiting for its first testers: please report what you find.
- The video needs captions; automatic ones are fine.
- Live streams are not supported.
- One voice for all speakers.
- No voice-over **into** Chinese, Japanese, Thai or Lithuanian yet: their voices need separate text processing.

### Build

Node.js 22 or newer and npm. The result does not depend on the operating system.

```
npm ci
npm run build            # .output/chrome-mv3
npm run build:firefox    # .output/firefox-mv2
npm test
```

Support for other sites is welcome as a pull request: see `entrypoints/captions.content.ts` (captions)
and `entrypoints/youtube.content.ts` (page integration). The engine and sync code know nothing about YouTube.

## Русский

Откройте видео и нажмите кнопку вверху плеера: синтезированный голос прочитает перевод поверх
приглушённого оригинала.

- **Приватно.** Текст видео не покидает компьютер. Скачиваются только модели, один раз.
- **Легко.** Небольшие модели для процессора: около 30 МБ на направление перевода и около 63 МБ на голос.
- **Много языков.** Модели перевода Mozilla и голоса Piper. Пары без английского переводятся через него.
- **Минимум прав.** Доступ к YouTube, хранилище для моделей, а в Chrome ещё фоновая страница и адрес, с которого качаются модели Mozilla.

Версия для Firefox пока почти не проверена, отзывы очень нужны.

Ограничения: нужны субтитры (подойдут автоматические), трансляции не поддерживаются, голос один на всех,
озвучки **на** китайский, японский, тайский и литовский пока нет.

## License

GPL-3.0-or-later. Third-party parts: [THIRD_PARTY.md](THIRD_PARTY.md).
