from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.conditions import IfCondition
from launch.substitutions import Command, FindExecutable, LaunchConfiguration
from launch.substitutions import PathJoinSubstitution
from launch_ros.actions import Node
from launch_ros.parameter_descriptions import ParameterValue
from launch_ros.substitutions import FindPackageShare


def generate_launch_description():
    package_share = FindPackageShare('robot_bringup')

    xacro_file = PathJoinSubstitution(
        [package_share, 'urdf', 'PhenoBot_v3.urdf.xacro']
    )
    default_rviz_config = PathJoinSubstitution(
        [package_share, 'config', 'phenobot.rviz']
    )

    use_sim_time = LaunchConfiguration('use_sim_time')
    use_joint_state_publisher_gui = LaunchConfiguration(
        'use_joint_state_publisher_gui'
    )
    rviz_config = LaunchConfiguration('rviz_config')

    robot_description = ParameterValue(
        Command(
            [FindExecutable(name='xacro'), ' "', xacro_file, '"']
        ),
        value_type=str,
    )

    return LaunchDescription(
        [
            DeclareLaunchArgument(
                'use_sim_time',
                default_value='false',
                description='Use the simulation clock when true.',
            ),
            DeclareLaunchArgument(
                'use_joint_state_publisher_gui',
                default_value='true',
                description=(
                    'Publish test wheel positions with the GUI. Set false when '
                    'ros2_control publishes /joint_states.'
                ),
            ),
            DeclareLaunchArgument(
                'rviz_config',
                default_value=default_rviz_config,
                description='Path to the RViz configuration file.',
            ),
            Node(
                package='robot_state_publisher',
                executable='robot_state_publisher',
                name='robot_state_publisher',
                output='screen',
                parameters=[
                    {'robot_description': robot_description},
                    {
                        'use_sim_time': ParameterValue(
                            use_sim_time,
                            value_type=bool,
                        )
                    },
                ],
            ),
            Node(
                package='joint_state_publisher_gui',
                executable='joint_state_publisher_gui',
                name='joint_state_publisher_gui',
                output='screen',
                condition=IfCondition(use_joint_state_publisher_gui),
                parameters=[
                    {
                        'use_sim_time': ParameterValue(
                            use_sim_time,
                            value_type=bool,
                        )
                    }
                ],
            ),
            Node(
                package='rviz2',
                executable='rviz2',
                name='rviz2',
                output='screen',
                arguments=['-d', rviz_config],
                parameters=[
                    {
                        'use_sim_time': ParameterValue(
                            use_sim_time,
                            value_type=bool,
                        )
                    }
                ],
            ),
        ]
    )
