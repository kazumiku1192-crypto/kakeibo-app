# 家計簿アプリ

## 共有構成

- Supabase Auth
- Supabase Database
- PWA

## 事前設定

1. Supabase で新しいプロジェクトを作成
2. `supabase-schema.sql` を SQL Editor で実行
3. `supabase-client.js` の `SUPABASE_URL` と `SUPABASE_ANON_KEY` を自分の値に変更

## 補足

- 一覧画面は 15 秒ごとに自動再取得します。
- iPhone / iPad のセーフエリアに合わせて余白を入れています。
