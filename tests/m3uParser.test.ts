import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getChannelById,
  parseM3U,
  registerDirectChannel,
} from '../server/services/m3uParser.js';

const SAMPLE_M3U = `#EXTM3U x-tvg-url="https://epg.kanya.io/us/guide.xml.gz"
#EXTINF:-1 tvg-id="beINSports1.fr@HD" tvg-logo="https://example.com/bein.png" group-title="Sports",beIN Sports 1 France (1080p)
https://stream.example.com/bein1/playlist.m3u8

#EXTINF:-1 tvg-id="1Plus1Ukraina.ua@SD" http-user-agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36" group-title="News;Sports",Test Sport News (720p) [Geo-blocked] [Not 24/7]
#EXTVLCOPT:http-user-agent=VLC/3.0.20
#EXTVLCOPT:http-referrer=https://broadcaster.example.com/
http://stream.example.org:8080/live/index.m3u8

#EXTINF:-1 tvg-id="MovieNet.us@SD" group-title="Movies",Classic Cinema
https://movies.example.com/cinema.m3u8

#EXTINF:-1 tvg-id="SkySportsF1.uk@HD" group-title="Sports",Sky Sports F1 (1080p)
https://sports.example.com/f1.m3u8
`;

describe('parseM3U', () => {
  it('parses attributes, multi-category titles, quality, flags, and headers safely even with commas inside quotes', () => {
    const countries = new Map([['fr', { name: 'France', flag: '🇫🇷' }]]);
    const channels = parseM3U(SAMPLE_M3U, { sourceId: 'test', countriesMap: countries });

    assert.equal(channels.length, 4);

    const bein = channels[0];
    assert.equal(bein.cleanName, 'beIN Sports 1 France');
    assert.equal(bein.quality, '1080p');
    assert.equal(bein.countryCode, 'fr');
    assert.equal(bein.countryName, 'France');
    assert.equal(bein.countryFlag, '🇫🇷');
    assert.equal(bein.isFootballFocused, true);
    assert.equal(bein.isHttpStream, false);
    assert.deepEqual(bein.categories, ['Sports']);

    const sportNews = channels[1];
    assert.equal(sportNews.cleanName, 'Test Sport News');
    assert.deepEqual(sportNews.categories, ['News', 'Sports']);
    assert.equal(sportNews.quality, '720p');
    assert.equal(sportNews.isGeoBlocked, true);
    assert.equal(sportNews.isNot247, true);
    assert.equal(sportNews.isHttpStream, true);
    assert.equal(sportNews.headers.userAgent, 'VLC/3.0.20');
    assert.equal(sportNews.headers.referrer, 'https://broadcaster.example.com/');

    const movie = channels[2];
    assert.equal(movie.isFootballFocused, false);
    assert.deepEqual(movie.categories, ['Movies']);

    const skyF1 = channels[3];
    assert.equal(skyF1.isFootballFocused, false);
    assert.deepEqual(skyF1.categories, ['Sports']);
  });
});

describe('registerDirectChannel', () => {
  it('registers direct stream URL with sanitized headers and resolves it by ID', async () => {
    const ch = await registerDirectChannel({
      streamUrl: 'https://93.184.216.34/live/1080p/index.m3u8',
      name: 'Direct Match Feed\r\n',
      headers: {
        referrer: 'https://origin.example.org/embed\r\n',
        userAgent: 'TestAgent/1.0\r\n',
      },
    });

    assert.ok(ch.id.startsWith('direct-'));
    assert.equal(ch.cleanName, 'Direct Match Feed');
    assert.equal(ch.sourceId, 'direct');
    assert.equal(ch.quality, '1080p');
    assert.equal(ch.headers.referrer, 'https://origin.example.org/embed');
    assert.equal(ch.headers.userAgent, 'TestAgent/1.0');

    const loaded = await getChannelById(ch.id);
    assert.equal(loaded?.streamUrl, ch.streamUrl);
  });

  it('rejects private/localhost URLs and non-http Referer schemes', async () => {
    await assert.rejects(() =>
      registerDirectChannel({ streamUrl: 'http://127.0.0.1:8080/live.m3u8' })
    );
    await assert.rejects(() =>
      registerDirectChannel({
        streamUrl: 'https://93.184.216.34/live/index.m3u8',
        headers: { referrer: 'javascript:alert(1)' },
      })
    );
  });
});
