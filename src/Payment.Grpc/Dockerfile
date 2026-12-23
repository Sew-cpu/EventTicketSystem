FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ["src/BuildingBlocks/BuildingBlocks.csproj", "src/BuildingBlocks/"]
COPY ["src/Payment.Grpc/Payment.Grpc.csproj", "src/Payment.Grpc/"]
RUN dotnet restore "src/Payment.Grpc/Payment.Grpc.csproj"

COPY ["src/BuildingBlocks/", "src/BuildingBlocks/"]
COPY ["src/Payment.Grpc/", "src/Payment.Grpc/"]
RUN dotnet publish "src/Payment.Grpc/Payment.Grpc.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
EXPOSE 5001
COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "Payment.Grpc.dll"]
