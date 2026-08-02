import math
from datetime import datetime, timedelta

# 地球相关常量
EARTH_AXIAL_TILT = 23.44 * math.pi / 180  # 地球自转轴倾角（弧度）
EARTH_RADIUS = 6371  # 地球半径（千米）

# 天文常量
SOLAR_DISK_SEMIDIAMETER = 0.2666  # 太阳视半径（度）
ATMOSPHERIC_REFRACTION = 0.5667  # 大气折射（度，标准值约0.5667°）
SUNRISE_SUNSET_ANGLE = -(SOLAR_DISK_SEMIDIAMETER + ATMOSPHERIC_REFRACTION)  # 日出日落时太阳中心的角度

def julian_day(date):
    """计算给定日期的儒略日"""
    year = date.year
    month = date.month
    day = date.day + (date.hour + date.minute/60 + date.second/3600) / 24
    
    if month <= 2:
        year -= 1
        month += 12
    
    a = year // 100
    b = 2 - a + (a // 4)
    
    julian_day = (365.25 * (year + 4716)) + (30.6001 * (month + 1)) + day + b - 1524.5
    return julian_day

def solar_declination(julian_day):
    """更精确的太阳赤纬计算"""
    n = julian_day - 2451545.0  # 自2000年1月1日起的天数
    solar_longitude = 280.460 + 0.9856474 * n  # 太阳黄经（度）
    solar_longitude = solar_longitude % 360
    
    mean_anomaly = 357.528 + 0.9856003 * n  # 太阳平近点角（度）
    mean_anomaly = mean_anomaly % 360
    
    # 太阳真黄经（考虑中心差）
    solar_true_longitude = solar_longitude + 1.915 * math.sin(math.radians(mean_anomaly)) + 0.020 * math.sin(math.radians(2 * mean_anomaly))
    solar_true_longitude = solar_true_longitude % 360
    
    # 黄赤交角
    obliquity = 23.439 - 0.0000004 * n
    
    # 太阳赤纬
    declination = math.asin(math.sin(math.radians(solar_true_longitude)) * math.sin(math.radians(obliquity)))
    return declination

def equation_of_time(julian_day):
    """计算时差（真太阳时与平太阳时的差值，单位：分钟）"""
    n = julian_day - 2451545.0
    solar_longitude = 280.460 + 0.9856474 * n
    solar_longitude = math.radians(solar_longitude % 360)
    
    mean_anomaly = 357.528 + 0.9856003 * n
    mean_anomaly = math.radians(mean_anomaly % 360)
    
    # 黄赤交角
    obliquity = math.radians(23.439 - 0.0000004 * n)
    
    # 计算时差
    eot = 229.18 * (0.000075 + 0.001868 * math.cos(solar_longitude) - 
                    0.032077 * math.sin(solar_longitude) - 
                    0.014615 * math.cos(2 * solar_longitude) - 
                    0.040849 * math.sin(2 * solar_longitude))
    return eot

def improved_calculate_sunrise_sunset(latitude, longitude, date=None, timezone=8):
    """
    改进的昼夜分布判断法计算日出日落时间
    考虑大气折射、太阳视半径、更精确的太阳赤纬计算和时差
    """
    if date is None:
        date = datetime.now()
    
    # 计算当天中午的儒略日
    noon_julian_day = julian_day(datetime(date.year, date.month, date.day, 12, 0, 0))
    
    # 计算太阳赤纬（弧度）
    declination = solar_declination(noon_julian_day)
    
    # 转换为弧度
    lat_rad = math.radians(latitude)
    
    # 计算日出日落时角（考虑大气折射和太阳视半径）
    cos_hour_angle = (math.sin(math.radians(SUNRISE_SUNSET_ANGLE)) - 
                     math.sin(lat_rad) * math.sin(declination)) / \
                    (math.cos(lat_rad) * math.cos(declination))
    
    # 检查是否有日出日落（极昼/极夜）
    if cos_hour_angle < -1:
        # 极昼
        return (datetime(date.year, date.month, date.day, 0, 0) + timedelta(hours=timezone),
                datetime(date.year, date.month, date.day, 23, 59) + timedelta(hours=timezone))
    elif cos_hour_angle > 1:
        # 极夜
        return None, None
    
    # 计算日出日落时角（弧度）
    hour_angle = math.acos(cos_hour_angle)
    
    # 计算时差（分钟）
    eot = equation_of_time(noon_julian_day)
    
    # 计算太阳正午时间（地方时）
    solar_noon = 12.0 - (longitude / 15.0) + (eot / 60.0)
    
    # 计算日出日落时间（地方时）
    sunrise_hour = solar_noon - (hour_angle * 180 / (math.pi * 15))
    sunset_hour = solar_noon + (hour_angle * 180 / (math.pi * 15))
    
    # 转换为UTC时间
    sunrise_utc = datetime(date.year, date.month, date.day) + timedelta(hours=sunrise_hour)
    sunset_utc = datetime(date.year, date.month, date.day) + timedelta(hours=sunset_hour)
    
    # 转换为指定时区
    sunrise_local = sunrise_utc + timedelta(hours=timezone)
    sunset_local = sunset_utc + timedelta(hours=timezone)
    
    return sunrise_local, sunset_local

# 格式化时间为HH:MM:SS
def format_time(time):
    return time.strftime("%H:%M:%S") if time else "N/A"

# 比较改进前后的昼夜分布判断法
def compare_methods(date=None):
    # 使用改进后的昼夜分布判断法
    sunrise_improved, sunset_improved = improved_calculate_sunrise_sunset(39.9042, 116.4074, date)
    
    # 使用你原来的昼夜分布判断法（简化版）
    sunrise_original, sunset_original = calculate_sunrise_sunset_by_daynight(39.9042, 116.4074, date)
    
    # 计算改进前后的差异
    sunrise_diff = (sunrise_improved - sunrise_original).total_seconds() if sunrise_improved and sunrise_original else 0
    sunset_diff = (sunset_improved - sunset_original).total_seconds() if sunset_improved and sunset_original else 0
    
    # 输出结果
    print(f"日期: {date.strftime('%Y-%m-%d') if date else datetime.now().strftime('%Y-%m-%d')}")
    print("\n日出时间:")
    print(f"改进前: {format_time(sunrise_original)}")
    print(f"改进后: {format_time(sunrise_improved)}")
    print(f"改进量: {sunrise_diff:.1f}秒 ({sunrise_diff/60:.2f}分钟)")
    
    print("\n日落时间:")
    print(f"改进前: {format_time(sunset_original)}")
    print(f"改进后: {format_time(sunset_improved)}")
    print(f"改进量: {sunset_diff:.1f}秒 ({sunset_diff/60:.2f}分钟)")
    
    # 计算昼长
    day_length_original = (sunset_original - sunrise_original).total_seconds() if sunrise_original and sunset_original else 0
    day_length_improved = (sunset_improved - sunrise_improved).total_seconds() if sunrise_improved and sunset_improved else 0
    
    print("\n昼长:")
    print(f"改进前: {day_length_original/3600:.2f}小时")
    print(f"改进后: {day_length_improved/3600:.2f}小时")
    print(f"昼长差异: {(day_length_improved - day_length_original)/60:.2f}分钟")

# 你原来的昼夜分布判断法（简化版，用于比较）
def calculate_sunrise_sunset_by_daynight(latitude, longitude, date=None):
    if date is None:
        date = datetime.now()
    
    # 计算一年中的第几天
    day_of_year = date.timetuple().tm_yday
    
    # 简化的太阳赤纬计算
    declination = EARTH_AXIAL_TILT * math.sin(2 * math.pi * day_of_year / 365.25)
    
    # 计算日出日落时角（不考虑大气折射）
    cos_hour_angle = -math.tan(math.radians(latitude)) * math.tan(declination)
    
    # 检查是否有日出日落（极昼/极夜）
    if cos_hour_angle < -1:
        return (datetime(date.year, date.month, date.day, 0, 0),
                datetime(date.year, date.month, date.day, 23, 59))
    elif cos_hour_angle > 1:
        return None, None
    
    hour_angle = math.acos(cos_hour_angle)
    
    # 计算太阳正午时间（简化，未考虑时差）
    solar_noon = 12.0 - (longitude / 15.0)
    
    # 计算日出日落时间
    sunrise_hour = solar_noon - (hour_angle * 180 / (math.pi * 15))
    sunset_hour = solar_noon + (hour_angle * 180 / (math.pi * 15))
    
    # 转换为日期时间对象（UTC+8）
    sunrise = datetime(date.year, date.month, date.day) + timedelta(hours=sunrise_hour + 8)
    sunset = datetime(date.year, date.month, date.day) + timedelta(hours=sunset_hour + 8)
    
    return sunrise, sunset

# 测试改进后的算法
if __name__ == "__main__":
    # 今天
    today = datetime.now()
    compare_methods(today)
    
    # 夏至（约6月21日）
    summer_solstice = datetime(today.year, 6, 21)
    print("\n\n夏至日 (6月21日) 的计算结果:")
    compare_methods(summer_solstice)
    
    # 冬至（约12月22日）
    winter_solstice = datetime(today.year, 12, 22)
    print("\n\n冬至日 (12月22日) 的计算结果:")
    compare_methods(winter_solstice)