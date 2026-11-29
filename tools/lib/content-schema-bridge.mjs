// tools/lib 共用的 content-schema 與 i18n 匯入（集中在一處，讓純函式模組的匯入清單短一點）
export { handoutSourceOf, isUnscoredLevel, levelSizeIssue, roleOfQuestion, splitHandout } from '@ledgerland/content-schema';
export { LOCALE_CODES } from '@ledgerland/i18n';
