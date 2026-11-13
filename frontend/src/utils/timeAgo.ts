export const timeAgo = (dateString: string) => {
    // 1. Parse the UTC string from backend
    const date = new Date(dateString);
    const now = new Date();
  
    // 2. Calculate difference in seconds
    // (Date objects in JS automatically handle the UTC conversion when subtracted)
    const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  
    // 3. Handle "Future" dates (slight clock skew)
    if (seconds < 5) return 'Just now';
  
    // 4. Formats
    let interval = seconds / 31536000;
    if (interval > 1) return Math.floor(interval) + 'y ago';
  
    interval = seconds / 2592000;
    if (interval > 1) return Math.floor(interval) + 'mo ago';
  
    interval = seconds / 86400;
    if (interval > 1) return Math.floor(interval) + 'd ago';
  
    interval = seconds / 3600;
    if (interval > 1) return Math.floor(interval) + 'h ago';
  
    interval = seconds / 60;
    if (interval > 1) return Math.floor(interval) + 'm ago';
  
    return Math.floor(seconds) + 's ago';
  };