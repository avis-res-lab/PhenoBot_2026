"""Simulated drive control with wheel/IMU local odometry fusion."""
from launch import LaunchDescription
from launch.actions import IncludeLaunchDescription
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import PathJoinSubstitution
from launch_ros.actions import Node
from launch_ros.substitutions import FindPackageShare


def generate_launch_description():
    package_share = FindPackageShare('phenobot_v4_bringup')
    return LaunchDescription([
        IncludeLaunchDescription(
            PythonLaunchDescriptionSource(PathJoinSubstitution(
                [package_share, 'launch', 'control.launch.py'])),
            launch_arguments={
                'controllers_file': PathJoinSubstitution(
                    [package_share, 'config', 'controllers_ekf.yaml']),
            }.items(),
        ),
        Node(
            package='phenobot_v4_bringup', executable='imu_covariance',
            name='imu_covariance', output='screen',
            parameters=[{'use_sim_time': True}],
        ),
        Node(
            package='robot_localization', executable='ekf_node',
            name='ekf_filter_node', output='screen',
            parameters=[PathJoinSubstitution(
                [package_share, 'config', 'ekf.yaml'])],
        ),
    ])
