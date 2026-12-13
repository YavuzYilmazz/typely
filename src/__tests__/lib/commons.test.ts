import { describe, expect, it } from 'vitest';
import { metaKey, parseCommonsInput, parseVideoInfoResponse, pickSources, stripHtml } from '../../lib/commons';

describe('parseCommonsInput', () => {
  it('parses a Commons file page URL', () => {
    expect(parseCommonsInput('https://commons.wikimedia.org/wiki/File:Is_Polar_Ice_Melting.webm')).toBe(
      'Is Polar Ice Melting.webm',
    );
  });

  it('decodes percent-encoded characters', () => {
    expect(parseCommonsInput('https://commons.wikimedia.org/wiki/File:Space_to_Ground-_That%E2%80%99s_no_Moon!.webm')).toBe(
      'Space to Ground- That’s no Moon!.webm',
    );
  });

  it('parses index.php?title= URLs and mobile URLs', () => {
    expect(parseCommonsInput('https://commons.wikimedia.org/w/index.php?title=File:Foo.webm&oldid=1')).toBe('Foo.webm');
    expect(parseCommonsInput('https://commons.m.wikimedia.org/wiki/File:Foo.ogv')).toBe('Foo.ogv');
  });

  it('parses original and transcoded upload URLs', () => {
    expect(parseCommonsInput('https://upload.wikimedia.org/wikipedia/commons/0/0a/Is_Polar_Ice_Melting.webm')).toBe(
      'Is Polar Ice Melting.webm',
    );
    expect(
      parseCommonsInput(
        'https://upload.wikimedia.org/wikipedia/commons/transcoded/0/0a/Is_Polar_Ice_Melting.webm/Is_Polar_Ice_Melting.webm.480p.vp9.webm',
      ),
    ).toBe('Is Polar Ice Melting.webm');
  });

  it('accepts bare file names, File: prefixes and TimedText page names', () => {
    expect(parseCommonsInput('foo bar.webm')).toBe('Foo bar.webm');
    expect(parseCommonsInput('File:Foo.webm')).toBe('Foo.webm');
    expect(parseCommonsInput('TimedText:Foo.webm.en.srt')).toBe('Foo.webm');
  });

  it('rejects empty input and non-media files', () => {
    expect(parseCommonsInput('   ')).toBeNull();
    expect(parseCommonsInput('https://commons.wikimedia.org/wiki/File:Photo.jpg')).toBeNull();
    expect(parseCommonsInput('https://www.youtube.com/watch?v=abc')).toBeNull();
  });
});

describe('metaKey', () => {
  it('normalises underscores and the first letter', () => {
    expect(metaKey('foo_bar.webm')).toBe('Foo bar.webm');
  });
});

describe('stripHtml', () => {
  it('removes tags, decodes entities and collapses whitespace', () => {
    expect(stripHtml('<a href="x">NASA</a>\n &amp; <b>JPL</b>')).toBe('NASA & JPL');
  });
});

describe('pickSources', () => {
  it('orders preferred transcodes and appends the original upload', () => {
    const sources = pickSources(
      [
        { src: '240', type: 'video/webm', transcodekey: '240p.vp9.webm' },
        { src: 'mov', type: 'video/quicktime', transcodekey: '360p.mpeg4.mov' },
        { src: '480', type: 'video/webm', transcodekey: '480p.vp9.webm' },
        { src: 'other', transcodekey: '144p.av1.webm' },
      ],
      'original',
    );
    expect(sources.map((s) => s.src)).toEqual(['480', '240', 'mov', 'original']);
    expect(sources[3].type).toBe('');
  });
});

describe('parseVideoInfoResponse', () => {
  it('maps pages to metadata and skips missing files', () => {
    const metas = parseVideoInfoResponse({
      query: {
        pages: {
          '-1': { title: 'File:Missing.webm', missing: '' },
          '42': {
            title: 'File:Is Polar Ice Melting.webm',
            videoinfo: [
              {
                url: 'https://upload.example/original.webm',
                descriptionurl: 'https://commons.wikimedia.org/wiki/File:Is_Polar_Ice_Melting.webm',
                thumburl: 'https://upload.example/thumb.jpg',
                duration: 78.5,
                derivatives: [{ src: 'https://upload.example/480.webm', type: 'video/webm', transcodekey: '480p.vp9.webm' }],
                extmetadata: {
                  Artist: { value: '<a href="//nasa.gov">NASA</a>' },
                  LicenseShortName: { value: 'Public domain' },
                  ObjectName: { value: 'Is Polar Ice Melting' },
                },
              },
            ],
          },
        },
      },
    });

    expect(metas.size).toBe(1);
    const meta = metas.get('Is Polar Ice Melting.webm');
    expect(meta).toMatchObject({
      file: 'Is Polar Ice Melting.webm',
      title: 'Is Polar Ice Melting',
      durationSec: 78.5,
      author: 'NASA',
      license: 'Public domain',
      licenseUrl: undefined,
      thumbUrl: 'https://upload.example/thumb.jpg',
    });
    expect(meta?.sources.map((s) => s.src)).toEqual(['https://upload.example/480.webm', 'https://upload.example/original.webm']);
  });

  it('falls back to the file name and placeholders when metadata is missing', () => {
    const metas = parseVideoInfoResponse({
      query: { pages: { '1': { title: 'File:Talk.ogv', videoinfo: [{ extmetadata: { ObjectName: { value: 12 } } }] } } },
    });
    const meta = metas.get('Talk.ogv');
    expect(meta?.title).toBe('12');
    expect(meta?.author).toBe('Unknown author');
    expect(meta?.license).toBe('See file page');
    expect(meta?.durationSec).toBe(0);
  });

  it('handles an empty response', () => {
    expect(parseVideoInfoResponse({}).size).toBe(0);
  });
});
