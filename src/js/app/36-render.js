function render(){
  renderStats();
  searchText = '';
  if(activeTab==='recurring') renderRecurring();
  else if(activeTab==='calendar') renderCalendar();
  else if(activeTab==='newstories') renderNewStories();
  else if(activeTab==='expenses') renderExpenses();
  else if(activeTab==='all') renderAllStories();
  else if(activeTab==='income') renderIncome();
  else if(activeTab==='ledger') renderLedger();
  else renderSchedule();
}

