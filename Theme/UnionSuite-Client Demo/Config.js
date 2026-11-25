// Load before Scripts/UnionSuiteTaskbar.js, then reload the page after changes.
// The legacy pipGreeting name now controls Biscuit; existing settings still work.
window.UnionSuiteTaskbarConfig = {
  ...window.UnionSuiteTaskbarConfig,
  pipGreeting: true // true = daily greeting; false = no Biscuit or reserved space.
};

// Read at each CCO tab click, so this file may load before or after zUnionSuite.js.
window.UnionSuiteCcoSwitchConfig = {
  ...window.UnionSuiteCcoSwitchConfig,
  enabled: true // true = CCO tabs switch in place; false = every CCO uses native page reloads.
};

// Read whenever the sidebar refreshes, so this file may load before or after zUnionSuite.js.
// Applies to CCOs with us-cco-rail (tab search above the sidebar's tabs).
window.UnionSuiteCcoSidebarConfig = {
  ...window.UnionSuiteCcoSidebarConfig,
  search: true,     // false hides the tab search box.
  searchMinTabs: 8  // Show search once the menu has at least this many tabs.
};

// Read each time a report is synced, so this file may load before or after zUnionSuite.js.
// The Copy icon in a native report's heading (copies the rows shown, as a table or CSV).
// A report's own classes win: us-report-copy turns it on, us-report-no-copy turns it off,
// us-report-copy-table / us-report-copy-csv turn it on with only that format.
window.UnionSuiteIqaCopyConfig = {
  ...window.UnionSuiteIqaCopyConfig,
  enabled: true, // true = every report offers Copy; false = only reports with us-report-copy.
  table: true,   // false removes Table from the menu.
  csv: true      // false removes CSV from the menu.
};
