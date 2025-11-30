import { NextResponse } from 'next/server';

// Helper function to extract and format cookies
function getCookies(setCookieHeaders: string[]): string {
  const cookies: string[] = [];
  
  setCookieHeaders.forEach(cookieStr => {
    // Extract just the key=value part (before any attributes like ; Path, ; Expires, etc.)
    const match = cookieStr.match(/^([^=;]+)=([^;]+)/);
    if (match) {
      cookies.push(`${match[1]}=${match[2]}`);
    }
  });
  
  return cookies.join('; ');
}

// Helper function to merge cookies
function mergeCookies(existing: string, newCookies: string[]): string {
  const cookieMap = new Map();
  
  // Parse existing cookies
  if (existing) {
    existing.split('; ').forEach(c => {
      const [key, ...value] = c.split('=');
      if (key) cookieMap.set(key, value.join('='));
    });
  }
  
  // Add new cookies
  newCookies.forEach(c => {
    const [key, ...value] = c.split('=');
    if (key) cookieMap.set(key, value.join('='));
  });
  
  return Array.from(cookieMap.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
}

export async function GET() {
  try {
    // Step 1: Visit the main NSE page to establish a session
    const sessionResponse = await fetch('https://www.nseindia.com', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': 'https://www.google.com/',
      },
      redirect: 'manual'
    });

    // Get cookies from the session
    const setCookies = sessionResponse.headers.getSetCookie();
    let cookies = getCookies(setCookies);

    // Step 2: Visit the market data page to establish proper session  
    const marketDataResponse = await fetch('https://www.nseindia.com/market-data', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cookie': cookies,
        'Referer': 'https://www.nseindia.com/',
      },
      redirect: 'manual'
    });

    const marketDataCookies = marketDataResponse.headers.getSetCookie();
    if (marketDataCookies && marketDataCookies.length > 0) {
      cookies = mergeCookies(cookies, marketDataCookies.map(c => {
        const match = c.match(/^([^=;]+)=([^;]+)/);
        return match ? `${match[1]}=${match[2]}` : '';
      }).filter(Boolean));
    }

    // Step 3: Fetch from the NSE API endpoint
    // Using: https://www.nseindia.com/api/snapshot-capital-market-largedeal
    const response = await fetch('https://www.nseindia.com/api/snapshot-capital-market-largedeal', {
      headers: {
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': 'https://www.nseindia.com/market-data/bulk-deals',
        'Origin': 'https://www.nseindia.com',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Connection': 'keep-alive',
        'Cookie': cookies
      },
      cache: 'no-store'
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`NSE API Error (${response.status}):`, errorText.substring(0, 500));
      throw new Error(`Failed to fetch data from NSE: ${response.status}`);
    }

    const data = await response.json();
    
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching NSE data:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch data from NSE' },
      { status: 500 }
    );
  }
}

