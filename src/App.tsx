import { useEffect, useMemo, useState } from 'react';
import './App.css';

type PageData = {
  title?: string;
  blog_image?: string;
  short_description?: string;
  page_url?: string;
  insta_image?: string;
  instagram_description?: string;
  facebook_image?: string;
  facebook_description?: string;
};

const SHEET_BASE_URL =
  'https://docs.google.com/spreadsheets/d/1J8a6FeStSnHZ63o6kgdRBeAw3_QB-8uodc_pRzMXU3Q/gviz/tq';

const SHEET_NAME = 'AI GENERATED DATA';

const ASSET =
  'https://www.shipbymail.com/blog/wp-content/themes/SBM-Blog/images';

function parseCSVRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const next = csvText[i + 1];

    if (char === '"' && next === '"') {
      value += '"';
      i++;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      row.push(value.trim());
      value = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (value || row.length) {
        row.push(value.trim());
        rows.push(row);
      }

      row = [];
      value = '';

      if (char === '\r' && next === '\n') i++;
    } else {
      value += char;
    }
  }

  if (value || row.length) {
    row.push(value.trim());
    rows.push(row);
  }

  return rows;
}

function cleanCellValue(value?: string, label?: string): string {
  let text = String(value || '').trim();

  if (label && text.toUpperCase().startsWith(label.toUpperCase())) {
    text = text.slice(label.length).trim();
  }

  return text;
}

function normalizeContentId(value?: string): string {
  return cleanCellValue(value, 'CONTENTID')
    .replace(/\uFEFF/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200D\u2060]/g, '')
    .trim();
}

function extractDriveFileId(value?: string): string {
  if (!value) return '';

  const text = String(value).trim();

  if (!text.includes('http') && !text.includes('/')) {
    return text;
  }

  return (
    text.match(/[?&]id=([^&]+)/)?.[1] ||
    text.match(/\/file\/d\/([^/]+)/)?.[1] ||
    text.match(/\/d\/([^/?]+)/)?.[1] ||
    text.match(/uc\?export=view&id=([^&]+)/)?.[1] ||
    text.match(/googleusercontent\.com\/d\/([^=?/]+)/)?.[1] ||
    ''
  );
}

function normalizeImageUrl(value?: string): string {
  if (!value) return '';

  const text = String(value).trim();
  const id = extractDriveFileId(text);

  if (!id) return text;

  return `https://drive.google.com/thumbnail?id=${id}&sz=w2000`;
}

function buildImageCandidates(url?: string): string[] {
  const base = String(url || '').trim();

  if (!base) return [];

  const id = extractDriveFileId(base);

  if (!id) {
    return [
      base,
      `https://images.weserv.nl/?url=${encodeURIComponent(
        base.replace(/^https?:\/\//, '')
      )}`,
    ];
  }

  return [
    `https://drive.google.com/thumbnail?id=${id}&sz=w2000`,
    `https://lh3.googleusercontent.com/d/${id}=s0`,
    `https://drive.google.com/uc?export=view&id=${id}`,
    `https://drive.google.com/open?id=${id}`,
    `https://drive.google.com/file/d/${id}/view`,
    base,
  ];
}

function SmartImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  const candidates = useMemo(() => buildImageCandidates(src), [src]);

  const [imageState, setImageState] = useState({
    src,
    index: 0,
  });

  const currentIndex = imageState.src === src ? imageState.index : 0;

  return (
    <img
      className={className}
      src={candidates[currentIndex] || src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (currentIndex < candidates.length - 1) {
          setImageState({
            src,
            index: currentIndex + 1,
          });
        }
      }}
    />
  );
}

function mapSheetRowToPageData(row: string[]): PageData {
  return {
    title: cleanCellValue(row[1], 'TITLE'),

    short_description: cleanCellValue(row[2], 'BLOG SHORT DESCRIPTION'),

    facebook_description: cleanCellValue(row[4], 'FACEBOOK DESCRIPTION'),

    instagram_description: cleanCellValue(row[5], 'INSTAGRAM DESCRIPTION'),

    blog_image: normalizeImageUrl(cleanCellValue(row[10], 'BLOG_IMAGE')),

    insta_image: normalizeImageUrl(
      cleanCellValue(row[11], 'INSTRAGRAM_IMAGE') ||
        cleanCellValue(row[11], 'INSTAGRAM_IMAGE')
    ),

    facebook_image: normalizeImageUrl(
      cleanCellValue(row[12], 'FACEBOOK IMAGE') ||
        cleanCellValue(row[12], 'FACEBOOK_IMAGE')
    ),

    page_url: cleanCellValue(row[16], 'post_url'),
  };
}

async function fetchSheetCsv(): Promise<string> {
  const params = new URLSearchParams({
    tqx: 'out:csv',
    sheet: SHEET_NAME,
  });

  const response = await fetch(`${SHEET_BASE_URL}?${params.toString()}`);

  if (!response.ok) {
    throw new Error(`Sheet fetch failed: ${response.status}`);
  }

  return response.text();
}

async function fetchContentById(contentId: string): Promise<PageData | null> {
  const cleanContentId = normalizeContentId(contentId);

  if (!cleanContentId) return null;

  const csvText = await fetchSheetCsv();
  const rows = parseCSVRows(csvText);

  let matchedRow: string[] | undefined;

  rows.forEach((row) => {
    const rowContentId = normalizeContentId(row[6]);

    if (rowContentId === cleanContentId) {
      matchedRow = row;
    }
  });

  if (!matchedRow) return null;

  return mapSheetRowToPageData(matchedRow);
}

function Header() {
  return (
    <>
      <header className="siteHeader">
        <div className="container headerInner">
          <div className="logoWrap">
            <img src={`${ASSET}/ship_logo.png`} alt="ShipByMail" />
            <img src={`${ASSET}/bbb-logo.webp`} alt="BBB" className="bbbLogo" />
          </div>

          <nav className="mainMenu">
            <a>HOW IT WORKS</a>
            <a>PRICING</a>
            <a>SUPPORT</a>

            <div className="accountBox">
              <a className="loginBtn">LOGIN</a>
              <a className="createBtn">CREATE ACCOUNT</a>
            </div>
          </nav>
        </div>
      </header>

      <section className="flagSection">
        <div className="container flagInfo">
          <a>
            <label>Shop and Ship</label>
            <img src={`${ASSET}/usFlag.png`} alt="US Flag" />
          </a>

          <a>
            <label>Shop and Ship</label>
            <img src={`${ASSET}/caFlag.png`} alt="CA Flag" />
          </a>

          <a>
            <label>Shop and Ship</label>
            <img src={`${ASSET}/mxFlag.png`} alt="MX Flag" />
          </a>
        </div>
      </section>
    </>
  );
}

function InstagramPreview({ data }: { data: PageData }) {
  if (!data.insta_image && !data.instagram_description) return null;

  return (
    <section className="instagramFullPagePreview">
      <div className="instagramFullShell">
        <main className="igMainFeed">
          <article className="igPost">
            <div className="igPostHeader">
              <div className="igAvatarRing">
                <img src={`${ASSET}/ship_logo.png`} alt="ShipByMail" />
              </div>

              <div className="igAccountInfo">
                <strong>ShipByMail</strong>
              </div>

              <button className="igFollowBtn">Follow</button>
              <button className="igMoreBtn">•••</button>
            </div>

            {data.insta_image && (
              <SmartImage
                src={data.insta_image}
                alt={data.title || ''}
                className="igPostImage"
              />
            )}

            <div className="igActionRow">
              <span>♡</span>
              <span>💬</span>
              <span>↗</span>
              <span className="igSave">⌑</span>
            </div>

            <div className="igLikes">75.1K likes</div>

            <div className="igCaption">
              <p>
                <strong>ShipByMail</strong>
              </p>

              {data.title && <p className="fbFullPostText">{data.title}</p>}

              {data.instagram_description && (
                <p className="fbFullPostText">{data.instagram_description}</p>
              )}
            </div>
          </article>
        </main>
      </div>
    </section>
  );
}

function FacebookPreview({ data }: { data: PageData }) {
  if (!data.facebook_image && !data.facebook_description) return null;

  return (
    <section className="facebookFullPagePreview">
      <div className="facebookFullShell">
        <main className="fbFullMain">
          <section className="fbFullFeedCol">
            <article className="fbFullPost">
              <div className="fbFullPostHeader">
                <img src={`${ASSET}/ship_logo.png`} alt="ShipByMail" />

                <div>
                  <strong>ShipByMail</strong>
                  <span>Just now · 🌐</span>
                </div>

                <button>•••</button>
              </div>

              {data.title && <p className="fbFullPostText">{data.title}</p>}

              {data.facebook_description && (
                <p className="fbFullPostText">{data.facebook_description}</p>
              )}

              {data.facebook_image && (
                <div className="fbFullPostImageWrap">
                  <SmartImage
                    src={data.facebook_image}
                    alt={data.title || ''}
                    className="fbFullPostImage"
                  />
                </div>
              )}

              <div className="fbFullStats">
                <span>👍😮 7</span>
                <span>2 comments · 209 views</span>
              </div>

              <div className="fbFullActions">
                <span>👍 Like</span>
                <span>💬 Comment</span>
                <span>↗ Share</span>
              </div>
            </article>
          </section>
        </main>
      </div>
    </section>
  );
}

function App() {
  const [data, setData] = useState<PageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        const id = new URLSearchParams(window.location.search).get('id');

        if (!id) {
          if (!cancelled) {
            setError('Missing content id in URL.');
            setLoading(false);
          }
          return;
        }

        const result = await fetchContentById(id);

        if (!result) {
          if (!cancelled) {
            setError(`No sheet row found for CONTENTID: ${id}`);
            setLoading(false);
          }
          return;
        }

        if (!cancelled) {
          setData(result);
          setLoading(false);
        }
      } catch (err) {
        console.error(err);

        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to load sheet content.'
          );
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <div className="status">Loading...</div>;

  if (error) return <div className="status">{error}</div>;

  if (!data) return <div className="status">No data found.</div>;

  return (
    <main>
      <Header />

      <section className="blogPostList">
        <div className="container">
          <h1 className="pageTitle">Latest Blog Posts</h1>

          <div className="contentGrid">
            <div className="leftCol">
              <article className="postInfoUpr">
                {data.blog_image && (
                  <div
                    style={{
                      backgroundImage: `url(${data.blog_image})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      backgroundRepeat: 'no-repeat',
                    }}
                    className="postfeatureImg"
                  >
                    <SmartImage
                      src={data.blog_image}
                      alt={data.title || ''}
                      className="blogImage"
                    />

                    <button className="imageZoomTrigger">
                      <img src={`${ASSET}/searchIcon.png`} alt="Zoom" />
                    </button>
                  </div>
                )}

                <div className="postInfo">
                  <div className="postTitle">
                    <a>{data.title}</a>
                  </div>

                  {data.short_description && (
                    <div className="postContent">
                      <p>{data.short_description}</p>
                    </div>
                  )}

                  <div className="authorInfo">
                    <img
                      src={`${ASSET}/person.png`}
                      alt="Author"
                      className="authorIcon"
                    />
                    <span>By</span>
                    <a>Ship By Mail</a>
                  </div>

                  {data.page_url && (
                    <div className="postReadMore">
                      <a
                        href={data.page_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Read more...
                      </a>
                    </div>
                  )}
                </div>
              </article>

              <InstagramPreview data={data} />
              <FacebookPreview data={data} />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export default App;