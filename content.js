let lastProcessedUrl = '';
let lastProcessedContent = '';
let lastProcessTime = 0;
const CACHE_DURATION = 5000;
const USELESS_SELECTORS = [
  'script',
  'style',
  'noscript',
  'iframe',
  'embed',
  'object',
  'video',
  'audio',
  'canvas',
  'svg',
  '.advertisement',
  '.ad',
  '.ads',
  '.sidebar',
  '.footer',
  '.header',
  '.nav',
  '.navigation',
  '.menu',
  '.social',
  '.comments',
  '.cookie-banner',
  '.popup',
  '.modal',
  '[role="banner"]',
  '[role="navigation"]',
  '[role="complementary"]',
  '[aria-label*="advertisement"]'
];

const CONTENT_SELECTORS = [
  'article',
  'main',
  '[role="main"]',
  '.documentation-content',
  '.doc-content',
  '.docs-content',
  '.developer-content',
  '#content',
  '.content',
  '.article',
  '.post',
  '.entry',
  '.blog-post',
  '.page-content',
  '.post-content',
  '.article-content',
  '.story-body',
  '.article-body',
  '.entry-content',
  '.post-body',
  '.topic-body',
  '.comment-content',
  '.message-content'
];

const turndownService = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*'
});
turndownService.addRule('removeUselessElements', {
  filter: function(node) {
    return USELESS_SELECTORS.some(selector => {
      try {
        return node.matches && node.matches(selector);
      } catch (e) {
        return false;
      }
    });
  },
  replacement: function() {
    return '';
  }
});

function cleanContent(element) {
  const clone = element.cloneNode(true);
  
  USELESS_SELECTORS.forEach(selector => {
    try {
      const elements = clone.querySelectorAll(selector);
      elements.forEach(el => el.remove());
    } catch (e) {}
  });
  
  const emptyElements = clone.querySelectorAll('p:empty, div:empty, span:empty');
  emptyElements.forEach(el => el.remove());
  
  const whitespaceElements = clone.querySelectorAll('*');
  whitespaceElements.forEach(el => {
    if (el.textContent.trim() === '' && el.children.length === 0) {
      el.remove();
    }
  });
  
  return clone;
}

function getBestContent() {
  let bestElement = null;
  let bestScore = 0;
  
  for (const selector of CONTENT_SELECTORS) {
    const element = document.querySelector(selector);
    if (element) {
      const score = scoreContentElement(element);
      if (score > bestScore) {
        bestScore = score;
        bestElement = element;
      }
    }
  }
  
  if (bestElement && bestScore > 50) {
    return cleanContent(bestElement);
  }
  
  const allElements = document.querySelectorAll('div, section, article, main');
  for (const element of allElements) {
    const score = scoreContentElement(element);
    if (score > bestScore) {
      bestScore = score;
      bestElement = element;
    }
  }
  
  if (bestElement && bestScore > 30) {
    return cleanContent(bestElement);
  }
  
  return cleanContent(document.body);
}

function scoreContentElement(element) {
  if (!element) return 0;
  
  const text = element.textContent.trim();
  const textLength = text.length;
  let score = Math.min(textLength / 10, 100);
  
  const tagName = element.tagName.toLowerCase();
  if (tagName === 'article') score += 20;
  if (tagName === 'main') score += 15;
  if (element.getAttribute('role') === 'main') score += 15;
  
  const className = element.className.toLowerCase();
  if (className.includes('content')) score += 10;
  if (className.includes('article')) score += 10;
  if (className.includes('post')) score += 8;
  if (className.includes('doc')) score += 8;
  
  if (className.includes('nav')) score -= 15;
  if (className.includes('sidebar')) score -= 15;
  if (className.includes('menu')) score -= 10;
  if (className.includes('footer')) score -= 10;
  if (className.includes('header')) score -= 10;
  
  const paragraphs = element.querySelectorAll('p').length;
  const headings = element.querySelectorAll('h1, h2, h3, h4, h5, h6').length;
  score += paragraphs * 2;
  score += headings * 3;
  
  const links = element.querySelectorAll('a').length;
  const linkRatio = links / Math.max(paragraphs, 1);
  if (linkRatio > 2) score -= linkRatio * 5;
  
  return Math.max(score, 0);
}

function processContent(hasSelection, selectionText) {
  const currentUrl = window.location.href;
  const currentTime = Date.now();
  
  if (!hasSelection && 
      currentUrl === lastProcessedUrl && 
      currentTime - lastProcessTime < CACHE_DURATION &&
      lastProcessedContent) {
    return lastProcessedContent;
  }
  
  let content;
  let markdown;
  
  if (hasSelection && selectionText) {
    const selection = window.getSelection();
    if (selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      const container = document.createElement('div');
      container.appendChild(range.cloneContents());
      content = cleanContent(container);
      markdown = turndownService.turndown(content.innerHTML);
    } else {
      markdown = selectionText.trim();
    }
  } else {
    content = getBestContent();
    markdown = turndownService.turndown(content.innerHTML);
  }
  
  markdown = markdown
    .replace(/\n\s*\n\s*\n/g, '\n\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/^[\s]*[-*+]\s+/gm, '- ')
    .replace(/^(#{1,6})\s+/gm, '$1 ')
    .replace(/```\s*\n\s*```/g, '')
    .replace(/\|\s*\|/g, '|')
    .replace(/^-{4,}$/gm, '---')
    .replace(/\[([^\]]*)\]\(\s*\)/g, '$1')
    .trim();
  
  const pageTitle = document.title;
  const pageUrl = window.location.href;
  
  if (pageTitle && !hasSelection) {
    markdown = `# ${pageTitle}\n\nSource: ${pageUrl}\n\n---\n\n${markdown}`;
  }
  
  if (!hasSelection) {
    lastProcessedUrl = currentUrl;
    lastProcessedContent = markdown;
    lastProcessTime = currentTime;
  }
  
  return markdown;
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) {
    console.warn('Clipboard API failed, trying fallback:', err);
  }
  
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    textArea.style.top = '-9999px';
    textArea.style.opacity = '0';
    textArea.style.pointerEvents = 'none';
    textArea.setAttribute('readonly', 'readonly');
    
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    textArea.setSelectionRange(0, text.length);
    
    const success = document.execCommand('copy');
    textArea.remove();
    
    if (success) {
      return true;
    }
  } catch (err) {
    console.warn('execCommand failed:', err);
  }
  
  try {
    const range = document.createRange();
    const selection = window.getSelection();
    const span = document.createElement('span');
    span.textContent = text;
    span.style.position = 'fixed';
    span.style.left = '-9999px';
    span.style.top = '-9999px';
    
    document.body.appendChild(span);
    range.selectNode(span);
    selection.removeAllRanges();
    selection.addRange(range);
    
    const success = document.execCommand('copy');
    span.remove();
    selection.removeAllRanges();
    
    if (success) {
      return true;
    }
  } catch (err) {
    console.warn('Range selection copy failed:', err);
  }
  
  console.error('All clipboard methods failed');
  return false;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "ping") {
    sendResponse({ success: true, ready: true });
    return true;
  }
  
  if (message.action === "processContent") {
    (async () => {
      try {
        const markdown = processContent(message.hasSelection, message.selectionText);
        
        if (!markdown || markdown.trim().length === 0) {
          chrome.runtime.sendMessage({
            action: "showNotification",
            text: "No content found to copy"
          });
          sendResponse({ success: false, error: "No content found" });
          return;
        }
        
        const success = await copyToClipboard(markdown);
        
        if (success) {
          const wordCount = markdown.split(/\s+/).filter(word => word.length > 0).length;
          const charCount = markdown.length;
          chrome.runtime.sendMessage({
            action: "showNotification",
            text: `Copied ${wordCount} words (${charCount} chars) as markdown!`
          });
          sendResponse({ success: true, wordCount, charCount });
        } else {
          chrome.runtime.sendMessage({
            action: "showNotification",
            text: "Failed to copy to clipboard - please try again"
          });
          sendResponse({ success: false, error: "Clipboard copy failed" });
        }
      } catch (error) {
        console.error('Error processing content:', error);
        chrome.runtime.sendMessage({
          action: "showNotification",
          text: `Error: ${error.message || 'Unknown error occurred'}`
        });
        sendResponse({ success: false, error: error.message });
      }
    })();
    
    return true;
  }
});

