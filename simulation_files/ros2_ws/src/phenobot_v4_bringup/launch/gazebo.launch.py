from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument, IncludeLaunchDescription
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import Command, FindExecutable, LaunchConfiguration
from launch.substitutions import IfElseSubstitution, PathJoinSubstitution
from launch_ros.actions import Node
from launch_ros.parameter_descriptions import ParameterValue
from launch_ros.substitutions import FindPackageShare


def generate_launch_description():
    package_share = FindPackageShare('phenobot_v4_bringup')
    ros_gz_sim_share = FindPackageShare('ros_gz_sim')

    xacro_file = PathJoinSubstitution(
        [package_share, 'urdf', 'PhenoBot_v4.urdf.xacro']
    )
    world_file = LaunchConfiguration('world')
    physics_engine = LaunchConfiguration('physics_engine')
    bridge_config = PathJoinSubstitution(
        [package_share, 'config', 'ros_gz_bridge.yaml']
    )

    spawn_x = LaunchConfiguration('x')
    spawn_y = LaunchConfiguration('y')
    spawn_z = LaunchConfiguration('z')
    spawn_roll = LaunchConfiguration('roll')
    spawn_pitch = LaunchConfiguration('pitch')
    spawn_yaw = LaunchConfiguration('yaw')
    headless = LaunchConfiguration('headless')

    robot_description = ParameterValue(
        Command([FindExecutable(name='xacro'), ' ', xacro_file]),
        value_type=str,
    )

    gazebo = IncludeLaunchDescription(
        PythonLaunchDescriptionSource(
            PathJoinSubstitution(
                [ros_gz_sim_share, 'launch', 'gz_sim.launch.py']
            )
        ),
        launch_arguments={
            'gz_args': [
                IfElseSubstitution(
                    headless,
                    if_value='-s ',
                    else_value='',
                ),
                '-r -v 4 --physics-engine ',
                physics_engine,
                ' ',
                world_file,
            ],
            'on_exit_shutdown': 'true',
        }.items(),
    )

    robot_state_publisher = Node(
        package='robot_state_publisher',
        executable='robot_state_publisher',
        name='robot_state_publisher',
        output='screen',
        parameters=[
            {'robot_description': robot_description},
            {'use_sim_time': True},
        ],
    )

    spawn_robot = Node(
        package='ros_gz_sim',
        executable='create',
        name='spawn_phenobot_v4',
        output='screen',
        parameters=[
            {
                'name': 'phenobot_v4',
                'topic': '/robot_description',
                'allow_renaming': False,
                'x': ParameterValue(spawn_x, value_type=float),
                'y': ParameterValue(spawn_y, value_type=float),
                'z': ParameterValue(spawn_z, value_type=float),
                'R': ParameterValue(spawn_roll, value_type=float),
                'P': ParameterValue(spawn_pitch, value_type=float),
                'Y': ParameterValue(spawn_yaw, value_type=float),
            }
        ],
    )

    ros_gz_bridge = Node(
        package='ros_gz_bridge',
        executable='parameter_bridge',
        name='ros_gz_bridge',
        output='screen',
        parameters=[
            {'config_file': bridge_config},
            {'use_sim_time': True},
        ],
    )

    return LaunchDescription(
        [
            DeclareLaunchArgument(
                'x', default_value='0.0', description='Spawn X position.'
            ),
            DeclareLaunchArgument(
                'y', default_value='0.0', description='Spawn Y position.'
            ),
            DeclareLaunchArgument(
                'z', default_value='0.0', description='Spawn Z position.'
            ),
            DeclareLaunchArgument(
                'roll', default_value='0.0', description='Spawn roll angle.'
            ),
            DeclareLaunchArgument(
                'pitch', default_value='0.0', description='Spawn pitch angle.'
            ),
            DeclareLaunchArgument(
                'yaw', default_value='0.0', description='Spawn yaw angle.'
            ),
            DeclareLaunchArgument(
                'headless',
                default_value='false',
                description='Run the Gazebo server without its GUI.',
            ),
            DeclareLaunchArgument(
                'world',
                default_value=PathJoinSubstitution(
                    [package_share, 'worlds', 'agriculture.world']
                ),
                description='Absolute path to the Gazebo world file.',
            ),
            DeclareLaunchArgument(
                'physics_engine',
                default_value='gz-physics-dartsim-plugin',
                description='Gazebo physics engine plugin.',
            ),
            gazebo,
            robot_state_publisher,
            ros_gz_bridge,
            spawn_robot,
        ]
    )
