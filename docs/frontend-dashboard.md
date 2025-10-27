# Frontend Dashboard Documentation

The Frontend Dashboard is a modern Next.js web application that provides real-time visualization of CANSAT telemetry data. Built with TypeScript, TailwindCSS, and shadcn/ui components, it offers a comprehensive mission control interface.

## Overview

**Location**: `GroundStation/ui/`  
**Framework**: Next.js 14 with TypeScript  
**Styling**: TailwindCSS + shadcn/ui components  
**State Management**: React hooks with WebSocket integration

## Architecture

```
WebSocket Client → State Management → UI Components
      ↓                   ↓              ↓
Real-time Data → React Context → Dashboard Widgets
      ↓                   ↓              ↓
   Charts ← Data Processing ← Component Library
```

## Key Features

### 1. Real-time Telemetry Display
- Live data streaming via WebSockets
- Automatic reconnection with status indicators
- Data pause/resume functionality
- Connection health monitoring

### 2. Comprehensive Dashboard Sections
- **System Status Cards**: Packet statistics and service health
- **Live Telemetry Panel**: Current sensor readings
- **Interactive Charts**: Time-series data visualization
- **GPS Map**: Position tracking and flight path
- **Data Table**: Detailed packet history
- **Malformed Packet Monitoring**: Data quality alerts

### 3. Modern UI Components
- Dark theme with gradient backgrounds
- Responsive design for desktop and mobile
- Glassmorphism effects and backdrop blur
- Smooth animations and transitions

## Component Architecture

### Main Dashboard (`src/app/page.tsx`)

#### State Management
```typescript
const [telemetryData, setTelemetryData] = useState<ProcessedTelemetry[]>([]);
const [currentPacket, setCurrentPacket] = useState<ProcessedTelemetry | null>(null);
const [systemStats, setSystemStats] = useState<SystemStats>({...});
const [alerts, setAlerts] = useState<any[]>([]);
const [malformedPackets, setMalformedPackets] = useState<any[]>([]);
const [isPaused, setIsPaused] = useState(false);
```

#### WebSocket Message Processing
```typescript
useEffect(() => {
  if (!lastMessage) return;
  
  const message = JSON.parse(lastMessage);
  
  switch (message.type) {
    case "telemetry":
      if (!isPaused) {
        const newPacket = message as ProcessedTelemetry;
        setCurrentPacket(newPacket);
        setTelemetryData(prev => [newPacket, ...prev.slice(0, 999)]);
      }
      break;
    
    case "malformed_telemetry":
      setMalformedPackets(prev => [message, ...prev.slice(0, 99)]);
      break;
      
    case "health":
      if (message.data?.stats) {
        setSystemStats(message.data.stats);
      }
      break;
  }
}, [lastMessage, isPaused]);
```

### WebSocket Hook (`src/hooks/use-websocket.tsx`)

#### Connection Management
```typescript
export function useWebSocket(url: string, options?: {
  reconnectAttempts?: number;
  reconnectInterval?: number;
}): UseWebSocketReturn {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('Disconnected');
  const [lastMessage, setLastMessage] = useState<string | null>(null);
  
  // Automatic reconnection logic
  // Ping/pong keep-alive mechanism
  // Error handling and recovery
}
```

#### Connection States
- **Connecting**: Initial connection attempt
- **Connected**: Active WebSocket connection
- **Disconnected**: Connection lost, attempting reconnection
- **Error**: Connection failed after max retries

### UI Components

#### System Status Cards
```typescript
<Card className="bg-slate-800/50 border-slate-700 backdrop-blur-sm">
  <CardHeader>
    <CardTitle>Packets Received</CardTitle>
    <Radio className="h-4 w-4 text-blue-400" />
  </CardHeader>
  <CardContent>
    <div className="text-2xl font-bold">{systemStats.packets_received}</div>
    <StatusIndicator status={dataFlowStatus} label="Data Flow" />
  </CardContent>
</Card>
```

#### Live Telemetry Panel
```typescript
{currentPacket && (
  <Card>
    <CardContent>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {/* Temperature */}
        {currentPacket.telemetry.temperature !== null && (
          <div className="flex items-center space-x-2">
            <Thermometer className="h-4 w-4 text-red-400" />
            <div>
              <div className="text-sm text-muted-foreground">Temperature</div>
              <div className="font-mono text-white">
                {currentPacket.telemetry.temperature.toFixed(1)}°C
              </div>
            </div>
          </div>
        )}
        {/* Other sensors... */}
      </div>
    </CardContent>
  </Card>
)}
```

### Telemetry Chart Component (`src/components/telemetry-chart.tsx`)

#### Chart Configuration
```typescript
export function TelemetryChart({ data, maxPoints = 50 }: TelemetryChartProps) {
  const chartData = useMemo(() => {
    return data
      .slice(0, maxPoints)
      .reverse()
      .map(packet => ({
        time: new Date(packet.received_at).toLocaleTimeString(),
        temperature: packet.telemetry.temperature ?? undefined,
        pressure: packet.telemetry.pressure ?? undefined,
        altitude: packet.telemetry.altitude ?? undefined,
        // Calculate acceleration magnitude
        acceleration: packet.telemetry.acceleration
          ? Math.sqrt(
              Math.pow(packet.telemetry.acceleration.x || 0, 2) +
              Math.pow(packet.telemetry.acceleration.y || 0, 2) +
              Math.pow(packet.telemetry.acceleration.z || 0, 2)
            )
          : undefined,
      }));
  }, [data, maxPoints]);
```

#### Responsive Chart Rendering
```typescript
<ResponsiveContainer width="100%" height="100%">
  <LineChart data={chartData}>
    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
    <XAxis stroke="#9CA3AF" fontSize={12} />
    <YAxis stroke="#9CA3AF" fontSize={12} />
    <Tooltip contentStyle={{
      backgroundColor: '#1F2937',
      border: '1px solid #374151',
      borderRadius: '6px'
    }} />
    
    {/* Dynamic line rendering based on data availability */}
    {chartData.some(d => d.temperature !== undefined) && (
      <Line
        dataKey="temperature"
        stroke="#EF4444"
        strokeWidth={2}
        dot={false}
        name="Temperature (°C)"
      />
    )}
  </LineChart>
</ResponsiveContainer>
```

### GPS Map Component (`src/components/telemetry-map.tsx`)

#### GPS Data Processing
```typescript
const gpsData = useMemo(() => {
  return data
    .filter(packet => 
      packet.telemetry.latitude !== undefined && 
      packet.telemetry.longitude !== undefined &&
      packet.telemetry.latitude !== null &&
      packet.telemetry.longitude !== null
    )
    .slice(0, 100) // Keep last 100 GPS points
    .reverse();
}, [data]);
```

#### Flight Path Visualization
```typescript
{gpsData.map((packet, index) => {
  const x = ((packet.telemetry.longitude! - bounds.minLng) / 
            (bounds.maxLng - bounds.minLng)) * 100;
  const y = ((bounds.maxLat - packet.telemetry.latitude!) / 
            (bounds.maxLat - bounds.minLat)) * 100;
  
  const isCurrent = index === 0;
  const isRecent = index < 10;
  
  return (
    <div
      className={`absolute w-2 h-2 rounded-full ${
        isCurrent ? 'bg-red-400 w-3 h-3 shadow-red-400/50' 
                  : isRecent ? 'bg-yellow-400' 
                           : 'bg-blue-400 opacity-60'
      }`}
      style={{ left: `${x}%`, top: `${y}%` }}
    />
  );
})}
```

### Data Table Component (`src/components/data-table.tsx`)

#### Safe Value Formatting
```typescript
const formatValue = (value: number | undefined | null, decimals = 2): string => {
  return value !== undefined && value !== null ? value.toFixed(decimals) : '—';
};

const formatVector = (vector: { x: number; y: number; z: number } | undefined | null): string => {
  if (!vector) return '—';
  const x = vector.x ?? 0;
  const y = vector.y ?? 0;
  const z = vector.z ?? 0;
  return `(${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`;
};
```

#### Status Indicators
```typescript
<td className="p-2">
  <div className="flex items-center space-x-2">
    {packet.validation_errors?.length > 0 ? (
      <XCircle className="h-4 w-4 text-red-400" title="Validation errors" />
    ) : packet.processed ? (
      <AlertTriangle className="h-4 w-4 text-yellow-400" title="Preprocessed" />
    ) : (
      <CheckCircle2 className="h-4 w-4 text-green-400" title="Valid" />
    )}
    
    <Badge variant="outline" className="text-xs">
      {packet.source}
    </Badge>
  </div>
</td>
```

## Data Types and Interfaces

### Core Telemetry Interface
```typescript
interface TelemetryData {
  serial: number;
  ppm?: number;
  temperature?: number;
  ct?: number;
  pressure?: number;
  altitude?: number;
  latitude?: number;
  longitude?: number;
  rotation?: { x: number; y: number; z: number };
  acceleration?: { x: number; y: number; z: number };
}

interface ProcessedTelemetry {
  id: string;
  telemetry: TelemetryData;
  received_at: string;
  source: string;
  processed: boolean;
  validation_errors?: string[];
}
```

### System Statistics
```typescript
interface SystemStats {
  packets_received: number;
  packets_processed: number;
  packets_stored: number;
  validation_errors: number;
  preprocessing_applied: number;
  websocket_clients: number;
}
```

## Styling and Theming

### TailwindCSS Configuration
```typescript
// Dark theme with custom variables
:root {
  --background: 222.2 84% 4.9%;
  --foreground: 210 40% 98%;
  --primary: 217.2 91.2% 59.8%;
  --secondary: 217.2 32.6% 17.5%;
  // ... other CSS variables
}
```

### Glassmorphism Effects
```css
.bg-slate-800/50 {
  background-color: rgb(30 41 59 / 0.5);
}

.backdrop-blur-sm {
  backdrop-filter: blur(4px);
}
```

### Gradient Backgrounds
```typescript
<div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-purple-500/20 via-transparent to-transparent" />
</div>
```

## Error Handling and Edge Cases

### Null/Undefined Value Safety
```typescript
// Safe telemetry value display
{currentPacket.telemetry.temperature !== undefined && 
 currentPacket.telemetry.temperature !== null && (
  <div className="font-mono text-white">
    {currentPacket.telemetry.temperature.toFixed(1)}°C
  </div>
)}
```

### WebSocket Error Recovery
```typescript
// JSON parsing with error handling
try {
  const message = JSON.parse(lastMessage);
  // Process message...
} catch (error) {
  console.error("Error parsing WebSocket message:", error, "Raw:", lastMessage);
  // Don't crash on JSON parse errors
}
```

### Connection Status Display
```typescript
const getConnectionStatusColor = () => {
  switch (connectionStatus) {
    case "Connected": return "text-green-500";
    case "Connecting": return "text-yellow-500";
    case "Disconnected": return "text-red-500";
    default: return "text-gray-500";
  }
};
```

## Performance Optimizations

### Data Limiting
```typescript
// Limit stored data to prevent memory issues
setTelemetryData(prev => [newPacket, ...prev.slice(0, 999)]); // Keep 1000 packets
setMalformedPackets(prev => [message, ...prev.slice(0, 99)]); // Keep 100 malformed
setAlerts(prev => [message, ...prev.slice(0, 99)]); // Keep 100 alerts
```

### Memoized Chart Data
```typescript
const chartData = useMemo(() => {
  return data.slice(0, maxPoints).reverse().map(packet => ({
    // Transform data for charts
  }));
}, [data, maxPoints]);
```

### Conditional Rendering
```typescript
// Only render components when data is available
{currentPacket && <LiveTelemetryPanel />}
{gpsData.length > 0 && <TelemetryMap />}
{alerts.length > 0 && <AlertsSection />}
```

## Responsive Design

### Grid Layouts
```typescript
// Responsive grid for status cards
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
  {/* Status cards */}
</div>

// Responsive telemetry display
<div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
  {/* Sensor readings */}
</div>
```

### Mobile Optimization
```typescript
// Mobile-friendly table scrolling
<div className="overflow-x-auto">
  <table className="w-full text-sm">
    {/* Table content */}
  </table>
</div>
```

## Development and Testing

### Local Development
```bash
cd GroundStation/ui
npm install
npm run dev
```

### Environment Configuration
```typescript
// Next.js environment variables
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
```

### Browser Testing
```javascript
// WebSocket connection testing in browser console
const ws = new WebSocket('ws://localhost:8000/ws/telemetry');
ws.onmessage = (event) => console.log(JSON.parse(event.data));
```

## Build and Deployment

### Production Build
```bash
npm run build
npm start
```

### Docker Configuration
```dockerfile
# Multi-stage build for optimization
FROM node:18-alpine AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml* ./
RUN npm install -g pnpm && pnpm install --frozen-lockfile

FROM node:18-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build
```

### Static Export (Optional)
```javascript
// next.config.js
module.exports = {
  output: 'standalone',
  trailingSlash: true,
  images: {
    unoptimized: true
  }
};
```

## Accessibility Features

### Keyboard Navigation
- Focus management for interactive elements
- Tab order optimization
- Keyboard shortcuts for common actions

### Screen Reader Support
- ARIA labels for complex UI elements
- Semantic HTML structure
- Status announcements for live data

### Visual Accessibility
- High contrast color scheme
- Configurable text sizes
- Motion reduction preferences

## Browser Compatibility

### Supported Browsers
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

### Progressive Enhancement
- Graceful degradation for older browsers
- Feature detection for WebSocket support
- Fallback UI for unsupported features

## Monitoring and Analytics

### Performance Metrics
- WebSocket connection stability
- Component render times
- Memory usage tracking
- User interaction analytics

### Error Tracking
```typescript
// Error boundary for React components
class ErrorBoundary extends React.Component {
  componentDidCatch(error, errorInfo) {
    console.error('Dashboard error:', error, errorInfo);
    // Send to monitoring service
  }
}
```

## Future Enhancements

### Planned Features
1. **Data Export**: CSV/JSON export functionality
2. **Playback Mode**: Historical data replay
3. **Custom Dashboards**: User-configurable layouts
4. **Alert Configuration**: Custom alert thresholds
5. **Mobile App**: React Native companion app

### Performance Improvements
1. **Virtual Scrolling**: For large data tables
2. **Chart Optimization**: Canvas-based rendering
3. **Data Compression**: Client-side data compression
4. **Offline Support**: Service worker implementation

## Related Documentation

- [API Reference](./api-reference.md) - Backend API endpoints
- [WebSocket Protocol](./websocket-protocol.md) - Real-time communication
- [Data Models](./data-models.md) - Type definitions
- [Deployment Guide](./deployment.md) - Production setup
