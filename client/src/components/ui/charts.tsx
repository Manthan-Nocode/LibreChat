import React, { useState } from 'react';
import { cn } from '~/utils';
import { ChartContainer, ChartTooltip } from './chart';

interface BarChartProps {
  data: Array<{
    name: string;
    value: number;
    color?: string;
  }>;
  className?: string;
  height?: number;
  showTooltip?: boolean;
  showAxes?: boolean;
}

export function BarChart({ data, className, height = 200, showTooltip = true, showAxes = true }: BarChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  
  const maxValue = Math.max(...data.map(item => item.value));
  const colors = [
    'bg-blue-500',
    'bg-green-500', 
    'bg-yellow-500',
    'bg-red-500',
    'bg-purple-500',
    'bg-pink-500',
    'bg-indigo-500',
    'bg-orange-500'
  ];

  return (
    <ChartContainer className={cn("relative", className)}>
      <div 
        className="flex items-end justify-between gap-2 px-4 py-2"
        style={{ height: `${height}px` }}
      >
        {data.map((item, index) => {
          const barHeight = maxValue > 0 ? (item.value / maxValue) * (height - 40) : 0;
          const color = item.color || colors[index % colors.length];
          
          return (
            <div
              key={item.name}
              className="relative flex-1 flex flex-col items-center group"
              onMouseEnter={() => showTooltip && setActiveIndex(index)}
              onMouseLeave={() => showTooltip && setActiveIndex(null)}
            >
              <div
                className={cn(
                  "w-full rounded-t-lg transition-all duration-500 min-h-[4px] cursor-pointer shadow-sm",
                  color,
                  "hover:scale-105 hover:shadow-md transform-gpu",
                  activeIndex === index && "ring-2 ring-blue-400/50 ring-offset-1"
                )}
                style={{ 
                  height: `${barHeight}px`,
                  transformOrigin: 'bottom'
                }}
              />
              {showAxes && (
                <span className="text-xs text-muted-foreground mt-2 truncate max-w-full">
                  {item.name}
                </span>
              )}
              
              {showTooltip && activeIndex === index && (
                <ChartTooltip className="absolute bottom-full mb-2 z-10">
                  <div className="font-medium">{item.name}</div>
                  <div className="text-sm text-muted-foreground">
                    {typeof item.value === 'number' 
                      ? item.value.toLocaleString() 
                      : item.value
                    }
                  </div>
                </ChartTooltip>
              )}
            </div>
          );
        })}
      </div>
    </ChartContainer>
  );
}

interface LineChartProps {
  data: Array<{
    name: string;
    value: number;
  }>;
  className?: string;
  height?: number;
  color?: string;
  showDots?: boolean;
}

export function LineChart({ data, className, height = 200, color = "stroke-blue-500", showDots = true }: LineChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  
  if (data.length === 0) return null;
  
  const maxValue = Math.max(...data.map(item => item.value));
  const minValue = Math.min(...data.map(item => item.value));
  const range = maxValue - minValue || 1;
  
  const width = 100; // Back to percentage for vertical orientation
  const chartHeight = height - 40; // leave space for labels
  
  // Calculate points for the line - vertical orientation
  const points = data.map((item, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = chartHeight - ((item.value - minValue) / range) * chartHeight;
    return { x, y, ...item };
  });
  
  const pathData = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');

  return (
    <ChartContainer className={cn("relative", className)}>
      <div className="relative" style={{ height: `${height}px` }}>
        <svg
          width="100%"
          height={chartHeight}
          viewBox={`0 0 ${width} ${chartHeight}`}
          className="absolute top-0 left-0"
        >
          {/* Grid lines */}
          <defs>
            <pattern id="grid" width="10" height="10" patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="currentColor" strokeWidth="1" className="text-muted-foreground/40"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
          
          {/* Line */}
          <path
            d={pathData}
            fill="none"
            strokeWidth="4"
            strokeOpacity="0.9"
            className={cn(color, "transition-all duration-300 drop-shadow-sm")}
          />
          
          {/* Dots */}
          {showDots && points.map((point, index) => (
            <circle
              key={index}
              cx={point.x}
              cy={point.y}
              r={activeIndex === index ? "8" : "6"}
              stroke="white"
              strokeWidth="2"
              className={cn(
                "fill-current transition-all duration-300 cursor-pointer drop-shadow-md",
                color.replace('stroke-', 'text-'),
                "opacity-100"
              )}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
            />
          ))}
        </svg>
        
        {/* Labels */}
        <div className="absolute bottom-0 left-0 right-0 flex justify-between px-2">
          {data.map((item, index) => (
            <span key={index} className="text-xs text-muted-foreground truncate">
              {item.name}
            </span>
          ))}
        </div>
        
        {/* Tooltip */}
        {activeIndex !== null && (
          <ChartTooltip 
            className="absolute z-10 pointer-events-none"
            style={{
              left: `${points[activeIndex].x}%`,
              top: `${points[activeIndex].y - 10}px`,
              transform: 'translateX(-50%)'
            }}
          >
            <div className="font-medium">{points[activeIndex].name}</div>
            <div className="text-sm text-muted-foreground">
              {points[activeIndex].value.toLocaleString()}
            </div>
          </ChartTooltip>
        )}
      </div>
    </ChartContainer>
  );
}

interface DonutChartProps {
  data: Array<{
    name: string;
    value: number;
    color?: string;
  }>;
  className?: string;
  size?: number;
  innerRadius?: number;
  showLabels?: boolean;
}

export function DonutChart({ data, className, size = 200, innerRadius = 60, showLabels = true }: DonutChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const radius = (size / 2) - 10;
  const center = size / 2;
  
  const colors = [
    'text-blue-500',
    'text-green-500', 
    'text-yellow-500',
    'text-red-500',
    'text-purple-500',
    'text-pink-500',
    'text-indigo-500',
    'text-orange-500'
  ];

  let cumulativePercentage = 0;
  
  const segments = data.map((item, index) => {
    const percentage = (item.value / total) * 100;
    const startAngle = (cumulativePercentage * 360) / 100;
    const endAngle = ((cumulativePercentage + percentage) * 360) / 100;
    
    cumulativePercentage += percentage;
    
    const x1 = center + radius * Math.cos((startAngle - 90) * Math.PI / 180);
    const y1 = center + radius * Math.sin((startAngle - 90) * Math.PI / 180);
    const x2 = center + radius * Math.cos((endAngle - 90) * Math.PI / 180);
    const y2 = center + radius * Math.sin((endAngle - 90) * Math.PI / 180);
    
    const largeArc = percentage > 50 ? 1 : 0;
    
    const outerPath = [
      `M ${center} ${center}`,
      `L ${x1} ${y1}`,
      `A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`,
      'Z'
    ].join(' ');
    
    const innerX1 = center + innerRadius * Math.cos((startAngle - 90) * Math.PI / 180);
    const innerY1 = center + innerRadius * Math.sin((startAngle - 90) * Math.PI / 180);
    const innerX2 = center + innerRadius * Math.cos((endAngle - 90) * Math.PI / 180);
    const innerY2 = center + innerRadius * Math.sin((endAngle - 90) * Math.PI / 180);
    
    const donutPath = [
      `M ${x1} ${y1}`,
      `A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2}`,
      `L ${innerX2} ${innerY2}`,
      `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${innerX1} ${innerY1}`,
      'Z'
    ].join(' ');
    
    return {
      ...item,
      percentage,
      path: donutPath,
      color: item.color || colors[index % colors.length]
    };
  });

  return (
    <ChartContainer className={cn("flex flex-col items-center", className)}>
      <div className="relative">
        <svg width={size} height={size} className="transform -rotate-90">
          {segments.map((segment, index) => (
            <path
              key={segment.name}
              d={segment.path}
              className={cn(
                "fill-current transition-all duration-300 cursor-pointer",
                segment.color,
                activeIndex === index ? "opacity-80" : "opacity-100"
              )}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
            />
          ))}
        </svg>
        
        {/* Center text */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center">
            <div className="text-2xl font-bold text-foreground">
              {total.toLocaleString()}
            </div>
            <div className="text-sm text-muted-foreground">Total</div>
          </div>
        </div>
        
        {/* Tooltip */}
        {activeIndex !== null && (
          <ChartTooltip className="absolute top-0 left-full ml-4 z-10">
            <div className="font-medium">{segments[activeIndex].name}</div>
            <div className="text-sm text-muted-foreground">
              {segments[activeIndex].value.toLocaleString()} ({segments[activeIndex].percentage.toFixed(1)}%)
            </div>
          </ChartTooltip>
        )}
      </div>
      
      {/* Legend */}
      {showLabels && (
        <div className="mt-4 flex flex-wrap gap-4 justify-center">
          {segments.map((segment, index) => (
            <div key={segment.name} className="flex items-center gap-2">
              <div className={cn("w-3 h-3 rounded-full", segment.color.replace('text-', 'bg-'))} />
              <span className="text-sm text-foreground">{segment.name}</span>
            </div>
          ))}
        </div>
      )}
    </ChartContainer>
  );
}