import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { chromiumBookmarks, findBookmarkSources, htmlBookmarks, readBookmarkSource, type BookmarkPlaces } from './bookmark-import'

const chromiumFile = {
  version: 1,
  roots: {
    bookmark_bar: {
      type: 'folder', name: 'Bookmarks bar', children: [
        { type: 'url', name: 'Admin', url: 'https://admin.example.com/' },
        { type: 'folder', name: 'Work', children: [{ type: 'url', name: ' Grafana ', url: 'https://grafana.example.com/d/1' }] },
        { type: 'url', name: 'Bookmarklet', url: 'javascript:alert(1)' }
      ]
    },
    other: { type: 'folder', name: 'Other bookmarks', children: [{ type: 'url', name: 'Settings', url: 'chrome://settings' }] },
    synced: { type: 'folder', name: 'Mobile bookmarks', children: [] }
  }
}

describe('chromiumBookmarks', () => {
  it('keeps the web pages, each with the folders it sits in', () => {
    expect(chromiumBookmarks(chromiumFile)).toEqual([
      { title: 'Admin', url: 'https://admin.example.com/', folder: 'Bookmarks bar' },
      { title: 'Grafana', url: 'https://grafana.example.com/d/1', folder: 'Bookmarks bar / Work' }
    ])
  })

  it('finds nothing in what is not a bookmarks file', () => {
    expect(chromiumBookmarks(null)).toEqual([])
    expect(chromiumBookmarks({ roots: { bar: 'nope' } })).toEqual([])
  })
})

describe('htmlBookmarks', () => {
  it('reads an exported bookmarks page, folders and all', () => {
    const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
  <DT><H3 ADD_DATE="1">Bookmarks Toolbar</H3>
  <DL><p>
    <DT><A HREF="https://admin.example.com/?a=1&amp;b=2" ADD_DATE="1">Admin &amp; ops</A>
    <DT><H3>Work</H3>
    <DL><p>
      <DT><A href='https://grafana.example.com/'>Grafana</A>
    </DL><p>
  </DL><p>
  <DT><A HREF="place:sort=8">Recent</A>
  <DT><A HREF="https://news.example.org/"><b>News</b></A>
</DL><p>`
    expect(htmlBookmarks(html)).toEqual([
      { title: 'Admin & ops', url: 'https://admin.example.com/?a=1&b=2', folder: 'Bookmarks Toolbar' },
      { title: 'Grafana', url: 'https://grafana.example.com/', folder: 'Bookmarks Toolbar / Work' },
      { title: 'News', url: 'https://news.example.org/', folder: null }
    ])
  })
})

describe('bookmark sources', () => {
  let home: string
  let places: BookmarkPlaces

  beforeEach(() => {
    home = mkdtempSync(path.join(os.tmpdir(), 'antumi-bookmark-import-'))
    places = { platform: 'darwin', home, env: {} }
  })

  afterEach(() => {
    rmSync(home, { recursive: true, force: true })
  })

  const write = (relative: string, content: unknown) => {
    const file = path.join(home, 'Library', 'Application Support', relative)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
  }

  it('lists each profile that has bookmarks, by the name the user gave it', async () => {
    write('Google/Chrome/Local State', { profile: { info_cache: { Default: { name: '个人' }, 'Profile 1': { name: '工作' }, 'Profile 2': { name: 'Empty' } } } })
    write('Google/Chrome/Default/Bookmarks', chromiumFile)
    write('Google/Chrome/Profile 1/Bookmarks', { roots: { bookmark_bar: { type: 'folder', name: 'Bar', children: [{ type: 'url', name: 'A', url: 'https://a.example.com/' }] } } })
    write('Microsoft Edge/Default/Bookmarks', chromiumFile)

    expect(await findBookmarkSources(places)).toEqual([
      { id: 'chrome/Default', browser: 'Google Chrome', profile: '个人', count: 2 },
      { id: 'chrome/Profile 1', browser: 'Google Chrome', profile: '工作', count: 1 },
      { id: 'edge/Default', browser: 'Microsoft Edge', profile: 'Default', count: 2 }
    ])
    expect(await readBookmarkSource('chrome/Profile 1', places)).toEqual([{ title: 'A', url: 'https://a.example.com/', folder: 'Bar' }])
  })

  it('reads only the bookmarks file of a known browser profile', async () => {
    write('Google/Chrome/Default/Bookmarks', chromiumFile)
    await expect(readBookmarkSource('chrome/../../Secrets', places)).rejects.toThrow('bookmarks-unreadable')
    await expect(readBookmarkSource('safari/Default', places)).rejects.toThrow('bookmarks-unreadable')
    await expect(readBookmarkSource('chrome/Profile 9', places)).rejects.toThrow('bookmarks-unreadable')
  })
})

describe('Chrome account bookmarks and wider Windows browser coverage', () => {
  let home: string
  let local: string
  let roaming: string
  let places: BookmarkPlaces

  beforeEach(() => {
    home = mkdtempSync(path.join(os.tmpdir(), 'antumi-bookmark-import-win-'))
    local = path.join(home, 'Local')
    roaming = path.join(home, 'Roaming')
    places = { platform: 'win32', home, env: { LOCALAPPDATA: local, APPDATA: roaming } }
  })

  afterEach(() => {
    rmSync(home, { recursive: true, force: true })
  })

  const writeAt = (root: string, relative: string, content: unknown) => {
    const file = path.join(root, relative)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
  }
  const bookmarksFile = (name: string, url: string, folder = '书签栏') => ({
    roots: { bookmark_bar: { type: 'folder', name: folder, children: [{ type: 'url', name, url }] } }
  })

  it('reads Chrome account bookmarks, merges local ones, and keeps one page per URL', async () => {
    writeAt(local, 'Google/Chrome/User Data/Local State', { profile: { info_cache: { Default: { name: '个人' } } } })
    writeAt(local, 'Google/Chrome/User Data/Default/AccountBookmarks', { roots: { bookmark_bar: { type: 'folder', name: '书签栏', children: [
      { type: 'url', name: 'Account A', url: 'https://account.example/' },
      { type: 'url', name: 'Shared account', url: 'https://shared.example/' }
    ] } } })
    expect(await findBookmarkSources(places)).toEqual([{ id: 'chrome/Default', browser: 'Google Chrome', profile: '个人', count: 2 }])
    expect(await readBookmarkSource('chrome/Default', places)).toEqual([
      { title: 'Account A', url: 'https://account.example/', folder: '书签栏' },
      { title: 'Shared account', url: 'https://shared.example/', folder: '书签栏' }
    ])

    writeAt(local, 'Google/Chrome/User Data/Default/Bookmarks', { roots: { bookmark_bar: { type: 'folder', name: '书签栏', children: [
      { type: 'url', name: 'Local B', url: 'https://local.example/' },
      { type: 'url', name: 'Shared local', url: 'https://shared.example/' }
    ] } } })
    expect(await findBookmarkSources(places)).toEqual([{ id: 'chrome/Default', browser: 'Google Chrome', profile: '个人', count: 3 }])
    expect(await readBookmarkSource('chrome/Default', places)).toEqual([
      { title: 'Local B', url: 'https://local.example/', folder: '书签栏' },
      { title: 'Shared local', url: 'https://shared.example/', folder: '书签栏' },
      { title: 'Account A', url: 'https://account.example/', folder: '书签栏' }
    ])
  })

  it('lists Ego Lite, Opera, Yandex and 360 from their Windows data folders', async () => {
    writeAt(local, 'Citro Labs/ego lite/User Data/Local State', { profile: { info_cache: { 'Profile 1': { name: '京' }, 'Ego Auth': { name: '您的 ego' } } } })
    writeAt(local, 'Citro Labs/ego lite/User Data/Profile 1/Bookmarks', bookmarksFile('Ego page', 'https://ego.example/'))
    writeAt(roaming, 'Opera Software/Opera Stable/Local State', { profile: { info_cache: { Default: { name: 'Opera' } } } })
    writeAt(roaming, 'Opera Software/Opera Stable/Default/Bookmarks', bookmarksFile('Opera page', 'https://opera.example/', 'Bookmarks bar'))
    writeAt(local, 'Yandex/YandexBrowser/User Data/Default/Bookmarks', bookmarksFile('Yandex page', 'https://yandex.example/'))
    writeAt(local, '360Chrome/Chrome/User Data/Default/Bookmarks', bookmarksFile('360 page', 'https://360.example/'))
    writeAt(local, '360ChromeX/Chrome/User Data/Default/Bookmarks', bookmarksFile('360 X page', 'https://360x.example/'))

    expect((await findBookmarkSources(places)).map(({ id, browser, count }) => ({ id, browser, count }))).toEqual([
      { id: 'ego/Profile 1', browser: 'Ego Lite', count: 1 },
      { id: 'opera/Default', browser: 'Opera', count: 1 },
      { id: 'yandex/Default', browser: 'Yandex Browser', count: 1 },
      { id: '360chrome/Default', browser: '360 极速浏览器', count: 1 },
      { id: '360chromex/Default', browser: '360 极速浏览器 X', count: 1 }
    ])
    expect(await readBookmarkSource('ego/Profile 1', places)).toEqual([{ title: 'Ego page', url: 'https://ego.example/', folder: '书签栏' }])
    expect(await readBookmarkSource('opera/Default', places)).toEqual([{ title: 'Opera page', url: 'https://opera.example/', folder: 'Bookmarks bar' }])
  })
})
