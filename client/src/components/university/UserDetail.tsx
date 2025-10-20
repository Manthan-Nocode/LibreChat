import React, { useState, useEffect } from 'react';
// Using Extension Labs' standard HTML elements with CSS classes
import { cn } from '~/utils';
import { useLocalize } from '~/hooks';
// Using simple charts compatible with Extension Labs
import { 
  User as UserIcon, 
  Mail, 
  Calendar, 
  DollarSign, 
  Activity, 
  Clock, 
  Zap,
  TrendingUp,
  AlertCircle,
  Shield,
  Settings
} from 'lucide-react';

interface User {
  _id: string;
  name: string;
  email: string;
  role: 'student' | 'faculty' | 'admin';
  department: string;
  status: 'active' | 'inactive' | 'suspended';
  quota: {
    monthlyBudget: number;
    dailyTokenLimit: number;
    currentSpent: number;
    tokensUsed: number;
  };
  stats: {
    totalRequests: number;
    totalCost: number;
    averageLatency: number;
    lastActive: string;
  };
  createdAt: string;
}

interface UserUsageData {
  date: string;
  requests: number;
  cost: number;
  tokens: number;
  model: string;
}

interface ModelUsage {
  model: string;
  requests: number;
  cost: number;
  tokens: number;
  percentage: number;
}

interface UserDetailProps {
  userId: string;
  onClose?: () => void;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'];

const UserDetail: React.FC<UserDetailProps> = ({ userId, onClose }) => {
  const [user, setUser] = useState<User | null>(null);
  const [usageData, setUsageData] = useState<UserUsageData[]>([]);
  const [modelUsage, setModelUsage] = useState<ModelUsage[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeframe, setTimeframe] = useState('7d');

  useEffect(() => {
    if (userId) {
      fetchUserDetail();
      fetchUserUsage();
    }
  }, [userId, timeframe]);

  const fetchUserDetail = async () => {
    try {
      const response = await fetch(`/api/enterprise/admin/users/${userId}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      if (response.ok) {
        const result = await response.json();
        setUser(result.data);
      }
    } catch (error) {
      console.error('Failed to fetch user detail:', error);
    }
  };

  const fetchUserUsage = async () => {
    try {
      setLoading(true);
      const [usageResponse, modelResponse] = await Promise.all([
        fetch(`/api/enterprise/admin/analytics/user-usage?userId=${userId}&timeframe=${timeframe}`, {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        }),
        fetch(`/api/enterprise/admin/analytics/user-models?userId=${userId}&timeframe=${timeframe}`, {
          headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
        })
      ]);

      if (usageResponse.ok) {
        const usageResult = await usageResponse.json();
        setUsageData(usageResult.data);
      }

      if (modelResponse.ok) {
        const modelResult = await modelResponse.json();
        setModelUsage(modelResult.data);
      }
    } catch (error) {
      console.error('Failed to fetch user usage:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 4
    }).format(amount);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-US').format(num);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'admin': return 'destructive';
      case 'faculty': return 'default';
      case 'student': return 'secondary';
      default: return 'outline';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'secondary';
      case 'inactive': return 'outline';
      case 'suspended': return 'destructive';
      default: return 'outline';
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const usagePercent = (user.quota.currentSpent / user.quota.monthlyBudget) * 100;
  const isOverBudget = usagePercent > 100;
  const isNearLimit = usagePercent > 80;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div className="flex items-start space-x-4">
          <div className="h-16 w-16 bg-blue-100 rounded-full flex items-center justify-center">
            <UserIcon className="h-8 w-8 text-blue-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">{user.name}</h1>
            <div className="flex items-center space-x-2 mt-1">
              <Mail className="h-4 w-4 text-gray-500" />
              <span className="text-gray-600">{user.email}</span>
            </div>
            <div className="flex items-center space-x-4 mt-2">
              <Badge variant={getRoleColor(user.role)}>{user.role}</Badge>
              <Badge variant={getStatusColor(user.status)}>{user.status}</Badge>
              <span className="text-sm text-gray-600">{user.department}</span>
            </div>
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          <Button variant="outline" size="sm">
            <Settings className="h-4 w-4 mr-2" />
            Edit User
          </Button>
          {onClose && (
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Requests</p>
                <p className="text-2xl font-bold">{formatNumber(user.stats.totalRequests)}</p>
              </div>
              <Activity className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Cost</p>
                <p className="text-2xl font-bold">{formatCurrency(user.stats.totalCost)}</p>
              </div>
              <DollarSign className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Avg Latency</p>
                <p className="text-2xl font-bold">{user.stats.averageLatency.toFixed(0)}ms</p>
              </div>
              <Clock className="h-8 w-8 text-yellow-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Tokens Used</p>
                <p className="text-2xl font-bold">{formatNumber(user.quota.tokensUsed)}</p>
              </div>
              <Zap className="h-8 w-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Budget Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <DollarSign className="h-5 w-5 mr-2" />
            Budget Status
            {(isOverBudget || isNearLimit) && (
              <AlertCircle className="h-5 w-5 ml-2 text-yellow-500" />
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium">Monthly Budget Usage</span>
              <span className={`text-sm font-bold ${isOverBudget ? 'text-red-600' : isNearLimit ? 'text-yellow-600' : 'text-green-600'}`}>
                {formatCurrency(user.quota.currentSpent)} / {formatCurrency(user.quota.monthlyBudget)}
              </span>
            </div>
            
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div 
                className={`h-3 rounded-full ${isOverBudget ? 'bg-red-500' : isNearLimit ? 'bg-yellow-500' : 'bg-green-500'}`}
                style={{ width: `${Math.min(usagePercent, 100)}%` }}
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-gray-600">Daily Token Limit:</span>
                <div className="font-medium">{formatNumber(user.quota.dailyTokenLimit)}</div>
              </div>
              <div>
                <span className="text-gray-600">Usage Percentage:</span>
                <div className={`font-medium ${isOverBudget ? 'text-red-600' : isNearLimit ? 'text-yellow-600' : 'text-green-600'}`}>
                  {usagePercent.toFixed(1)}%
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Analytics Tabs */}
      <Tabs defaultValue="usage" className="space-y-4">
        <TabsList>
          <TabsTrigger value="usage">Usage Analytics</TabsTrigger>
          <TabsTrigger value="models">Model Usage</TabsTrigger>
          <TabsTrigger value="activity">Activity Log</TabsTrigger>
        </TabsList>

        <TabsContent value="usage" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Usage Over Time */}
            <Card>
              <CardHeader>
                <CardTitle>Usage Over Time</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] flex items-center justify-center">
                  {loading ? (
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  ) : usageData.length > 0 ? (
                    <div className="w-full space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {usageData.slice(-7).map((data, index) => (
                          <div key={index} className="p-3 border rounded-lg">
                            <div className="text-sm font-medium text-gray-600">{formatDate(data.date)}</div>
                            <div className="mt-1 space-y-1">
                              <div className="flex justify-between text-sm">
                                <span>Requests:</span>
                                <span className="font-medium">{formatNumber(data.requests)}</span>
                              </div>
                              <div className="flex justify-between text-sm">
                                <span>Cost:</span>
                                <span className="font-medium">{formatCurrency(data.cost)}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="text-gray-500">No usage data available</div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Cost Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle>Daily Cost Breakdown</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] flex items-center justify-center">
                  {loading ? (
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  ) : usageData.length > 0 ? (
                    <div className="w-full space-y-4">
                      <div className="space-y-2">
                        {usageData.slice(-7).map((data, index) => {
                          const maxCost = Math.max(...usageData.map(d => d.cost));
                          const barWidth = maxCost > 0 ? (data.cost / maxCost) * 100 : 0;
                          return (
                            <div key={index} className="space-y-1">
                              <div className="flex justify-between text-sm">
                                <span className="text-gray-600">{formatDate(data.date)}</span>
                                <span className="font-medium">{formatCurrency(data.cost)}</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-2">
                                <div 
                                  className="bg-blue-600 h-2 rounded-full transition-all" 
                                  style={{ width: `${barWidth}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="text-gray-500">No cost data available</div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="models" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Model Distribution */}
            <Card>
              <CardHeader>
                <CardTitle>Model Usage Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] flex items-center justify-center">
                  {loading ? (
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                  ) : modelUsage.length > 0 ? (
                    <div className="w-full space-y-4">
                      <div className="space-y-3">
                        {modelUsage.map((model, index) => {
                          const maxRequests = Math.max(...modelUsage.map(m => m.requests));
                          const barWidth = maxRequests > 0 ? (model.requests / maxRequests) * 100 : 0;
                          return (
                            <div key={model.model} className="space-y-2">
                              <div className="flex justify-between items-center">
                                <div className="flex items-center space-x-2">
                                  <div 
                                    className="w-3 h-3 rounded-full" 
                                    style={{ backgroundColor: COLORS[index % COLORS.length] }}
                                  />
                                  <span className="font-medium">{model.model}</span>
                                </div>
                                <span className="text-sm text-gray-600">{model.percentage.toFixed(1)}%</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-2">
                                <div 
                                  className="h-2 rounded-full transition-all" 
                                  style={{ 
                                    width: `${barWidth}%`,
                                    backgroundColor: COLORS[index % COLORS.length]
                                  }}
                                />
                              </div>
                              <div className="text-xs text-gray-500">
                                {formatNumber(model.requests)} requests
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="text-gray-500">No model usage data available</div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Model Details */}
            <Card>
              <CardHeader>
                <CardTitle>Model Performance</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {modelUsage.map((model, index) => (
                    <div key={model.model} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex items-center space-x-3">
                        <div 
                          className="w-4 h-4 rounded-full" 
                          style={{ backgroundColor: COLORS[index % COLORS.length] }}
                        />
                        <div>
                          <h4 className="font-medium">{model.model}</h4>
                          <p className="text-sm text-gray-600">
                            {formatNumber(model.requests)} requests
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium">{formatCurrency(model.cost)}</div>
                        <div className="text-sm text-gray-600">
                          {formatNumber(model.tokens)} tokens
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="activity" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>User Information</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-gray-600">User ID</label>
                    <p className="text-sm font-mono bg-gray-100 p-2 rounded">{user._id}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-600">Department</label>
                    <p className="mt-1">{user.department}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-600">Account Created</label>
                    <p className="mt-1">{formatDate(user.createdAt)}</p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-gray-600">Last Active</label>
                    <p className="mt-1">{formatDate(user.stats.lastActive)}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-600">Account Status</label>
                    <div className="mt-1">
                      <Badge variant={getStatusColor(user.status)}>{user.status}</Badge>
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-600">Role</label>
                    <div className="mt-1">
                      <Badge variant={getRoleColor(user.role)}>{user.role}</Badge>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default UserDetail;