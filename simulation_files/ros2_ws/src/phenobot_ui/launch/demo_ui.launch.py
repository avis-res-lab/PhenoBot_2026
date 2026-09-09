from launch import LaunchDescription
from launch_ros.actions import Node


def generate_launch_description():
    return LaunchDescription([
        Node(
            package='phenobot_ui',
            executable='demo_status_publisher',
            name='demo_status_publisher',
            output='screen',
        ),
        Node(
            package='phenobot_ui',
            executable='ui_server',
            name='phenobot_ui',
            output='screen',
        ),
    ])
