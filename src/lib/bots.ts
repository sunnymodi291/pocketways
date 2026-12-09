/** Crawlers, link previews, monitors and scripts. Their visits are not people, so they are not counted. */
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|gtmetrix|preview|facebookexternalhit|whatsapp|telegram|discord|curl|wget|python|node-fetch|axios|go-http|java\/|okhttp|monitor|uptime|pingdom|scrapy|httpclient|phantom|puppeteer|playwright|selenium/i;
export const isBot = (ua: string | null | undefined) => !ua || BOT.test(ua);
