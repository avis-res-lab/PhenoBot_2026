from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.conditions import IfCondition
from launch.substitutions import Command, FindExecutable, LaunchConfiguration
from launch.substitutions import PathJoinSubstitution, PythonExpression
from launch_ros.actions import Node
from launch_ros.parameter_descriptions import ParameterValue
from launch_ros.substitutions import FindPackageShare


def generate_launch_description():
    package_share = FindPackageShare('phenobot_v4_bringup')
    xacro_file = PathJoinSubstitution(
        [package_share, 'urdf', 'PhenoBot_v4.urdf.xacro']
    )
    default_rviz_config = PathJoinSubstitution(
        [package_share, 'config', 'phenobot.rviz']
    )

    use_sim_time = LaunchConfiguration('use_sim_time')
    publish_joint_states = LaunchConfiguration('publish_joint_states')
    use_joint_state_publisher_gui = LaunchConfiguration(
        'use_joint_state_publisher_gui'
    )
    rviz_config = LaunchConfiguration('rviz_config')

    robot_description = ParameterValue(
        Command([FindExecutable(name='xacro'), ' ', xacro_file]),
        value_type=str,
    )
    gui_condition = IfCondition(
        PythonExpression(
            [
                "'",
                publish_joint_states,
                "' == 'true' and '",
                use_joint_state_publisher_gui,
                "' == 'true'",
            ]
        )
    )
    headless_condition = IfCondition(
        PythonExpression(
            [
                "'",
                publish_joint_states,
                "' == 'true' and '",
                use_joint_state_publisher_gui,
                "' != 'true'",
            ]
        )
    )

    common_time_parameter = {
        'use_sim_time': ParameterValue(use_sim_time, value_type=bool)
    }

    return LaunchDescription(
        [
            DeclareLaunchArgument(
                'use_sim_time',
                default_value='false',
                description='Use the simulation clock when true.',
            ),
            DeclareLaunchArgument(
                'publish_joint_states',
                default_value='true',
                description=(
                    'Run a preview joint-state publisher. Set false when a '
                    'ros2_control joint-state broadcaster is active.'
                ),
            ),
            DeclareLaunchArgument(
                'use_joint_state_publisher_gui',
                default_value='true',
                description=(
                    'Use the GUI joint-state publisher; false selects the '
                    'headless publisher.'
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
                    common_time_parameter,
                ],
            ),
            Node(
                package='joint_state_publisher_gui',
                executable='joint_state_publisher_gui',
                name='joint_state_publisher_gui',
                output='screen',
                condition=gui_condition,
                parameters=[common_time_parameter],
            ),
            Node(
                package='joint_state_publisher',
                executable='joint_state_publisher',
                name='joint_state_publisher',
                output='screen',
                condition=headless_condition,
                parameters=[common_time_parameter],
            ),
            Node(
                package='rviz2',
                executable='rviz2',
                name='rviz2',
                output='screen',
                arguments=['-d', rviz_config],
                parameters=[common_time_parameter],
            ),
        ]
    )
