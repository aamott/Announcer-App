import type { WidgetType } from './models.js';

export type FeedWidgetType = Exclude<WidgetType, 'callout'>;

export const WIDGET_TYPES = {
  announcement: {
    label: 'Announcement',
    description: 'Show a feed of announcements, updates, and news on your site.',
  },
  callout: {
    label: 'Callout',
    description: 'Show a focused message with a heading, text, and optional link.',
  },
  blog: {
    label: 'Blog',
    description: 'Publish text posts visitors can open and read on your site.',
  },
  faq: {
    label: 'FAQ',
    description: 'Give visitors a list of questions they can expand to see the answers.',
  },
} as const satisfies Record<WidgetType, { label: string; description: string }>;

export const FEED_CONTENT = {
  announcement: { item: 'announcement', list: 'Announcements', title: 'Title', body: 'Message' },
  blog: { item: 'post', list: 'Posts', title: 'Title', body: 'Post' },
  faq: { item: 'question', list: 'Questions', title: 'Question', body: 'Answer' },
} as const satisfies Record<
  FeedWidgetType,
  { item: string; list: string; title: string; body: string }
>;

export function isFeedWidgetType(type: WidgetType): type is FeedWidgetType {
  return type !== 'callout';
}
