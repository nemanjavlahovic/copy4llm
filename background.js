chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "copy4llm",
    title: "Copy4LLM",
    contexts: ["selection", "page"]
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "copy4llm") {
    try {
      await ensureContentScript(tab.id);
      
      const response = await chrome.tabs.sendMessage(tab.id, {
        action: "processContent",
        selectionText: info.selectionText,
        hasSelection: !!info.selectionText
      });
      
      if (!response || !response.success) {
        setTimeout(async () => {
          try {
            await chrome.tabs.sendMessage(tab.id, {
              action: "processContent",
              selectionText: info.selectionText,
              hasSelection: !!info.selectionText
            });
          } catch (retryError) {
            console.error('Retry failed:', retryError);
            showErrorNotification('Failed to process content. Please try again.');
          }
        }, 500);
      }
    } catch (error) {
      console.error('Context menu error:', error);
      showErrorNotification('Failed to process content. Please refresh the page and try again.');
    }
  }
});

async function ensureContentScript(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { action: "ping" });
  } catch (error) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['libs/turndown.js', 'content.js']
      });
      await new Promise(resolve => setTimeout(resolve, 100));
    } catch (injectionError) {
      console.error('Failed to inject content script:', injectionError);
      throw injectionError;
    }
  }
}

function showErrorNotification(message) {
  chrome.notifications.create({
    type: "basic",
    iconUrl: "icons/icon48.png",
    title: "Copy4LLM - Error",
    message: message
  });
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command === "copy-content") {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tabs[0]) {
        await ensureContentScript(tabs[0].id);
        await chrome.tabs.sendMessage(tabs[0].id, {
          action: "processContent",
          selectionText: null,
          hasSelection: false
        });
      }
    } catch (error) {
      console.error('Keyboard shortcut error:', error);
      showErrorNotification('Failed to process content via keyboard shortcut.');
    }
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "showNotification") {
    chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/icon48.png",
      title: "Copy4LLM",
      message: message.text
    });
  }
});

